-- Remitos conectados al stock: cada remito emitido descuenta del depósito elegido (por defecto Escobar) y al anularlo se devuelve.
-- Las ventas no mueven stock por sí solas: lo que sale del depósito es lo que se remite. Los remitos anteriores a esta migración no se tocan.
alter table public.remitos add column if not exists warehouse_id uuid references public.warehouses(id);

drop function if exists public.create_remito(uuid, date, text, text, integer, text, jsonb);
create or replace function public.create_remito(p_sale_id uuid, p_issue_date date, p_address text, p_contact text, p_packages integer, p_notes text, p_lines jsonb, p_warehouse uuid default null)
 returns jsonb language plpgsql set search_path to '' as $function$
declare
  s public.sales%rowtype; v_id uuid; v_number bigint; it jsonb; sl public.sale_lines%rowtype;
  v_qty numeric; v_done numeric; n int := 0; v_wh uuid;
begin
  select * into s from public.sales where id = p_sale_id and deleted_at is null for update;
  if not found then raise exception 'La venta no existe o no tenes acceso.'; end if;
  if s.status = 'cancelled' then raise exception 'La venta esta anulada.'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'Elegi al menos un producto para el remito.'; end if;
  if p_warehouse is null then select id into v_wh from public.warehouses where code = 'escobar'; else v_wh := p_warehouse; end if;
  if not exists (select 1 from public.warehouses where id = v_wh and is_active) then raise exception 'El deposito elegido no existe o esta inactivo.'; end if;

  insert into public.remitos(sale_id, issue_date, delivery_address, contact_text, packages, notes, warehouse_id)
  values (p_sale_id, coalesce(p_issue_date, current_date), nullif(trim(p_address), ''), nullif(trim(p_contact), ''), p_packages, nullif(trim(p_notes), ''), v_wh)
  returning id, number into v_id, v_number;

  for it in select * from jsonb_array_elements(p_lines) loop
    v_qty := (it->>'quantity')::numeric;
    if v_qty is null or v_qty <= 0 then raise exception 'Las cantidades del remito deben ser mayores a cero.'; end if;
    select * into sl from public.sale_lines where id = (it->>'sale_line_id')::uuid and sale_id = p_sale_id;
    if not found then raise exception 'Un producto no pertenece a esta venta.'; end if;
    select coalesce(sum(rl.quantity), 0) into v_done from public.remito_lines rl join public.remitos r on r.id = rl.remito_id
      where rl.sale_line_id = sl.id and r.status = 'issued' and r.deleted_at is null and r.id <> v_id;
    if v_qty > sl.quantity - v_done then
      raise exception 'Renglon %: pediste % pero solo quedan % por entregar.', sl.line_no, v_qty, sl.quantity - v_done;
    end if;
    n := n + 1;
    insert into public.remito_lines(remito_id, sale_line_id, line_no, code_text, description, quantity, observations)
    values (v_id, sl.id, n, sl.code_text, coalesce(nullif(trim(it->>'description'), ''), sl.description), v_qty, nullif(trim(it->>'observations'), ''));
  end loop;
  return jsonb_build_object('id', v_id, 'number', v_number);
end $function$;
revoke all on function public.create_remito(uuid, date, text, text, integer, text, jsonb, uuid) from anon, public;
grant execute on function public.create_remito(uuid, date, text, text, integer, text, jsonb, uuid) to authenticated;

-- Salida de stock al emitir cada renglón (solo si el renglón de la venta tiene producto vinculado).
create or replace function private.remito_line_stock_out() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_var uuid; r public.remitos%rowtype;
begin
  select variant_id into v_var from public.sale_lines where id = new.sale_line_id;
  if v_var is null then return new; end if;
  select * into r from public.remitos where id = new.remito_id;
  if r.warehouse_id is null then return new; end if;
  insert into public.stock_movements(warehouse_id, variant_id, movement_date, movement_type, quantity, source_type, source_id, notes, created_by)
  values (r.warehouse_id, v_var, r.issue_date, 'out', -new.quantity, 'remito', r.id, 'Remito ' || lpad(r.number::text, 8, '0'), auth.uid());
  return new;
end $$;
drop trigger if exists remito_lines_stock_out on public.remito_lines;
create trigger remito_lines_stock_out after insert on public.remito_lines for each row execute function private.remito_line_stock_out();

-- Al anular el remito se devuelve lo que había salido (solo si ese remito movió stock).
create or replace function private.remito_cancel_stock_in() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.status = 'issued' and new.status = 'cancelled' then
    insert into public.stock_movements(warehouse_id, variant_id, movement_date, movement_type, quantity, source_type, source_id, notes, created_by)
    select m.warehouse_id, m.variant_id, (now() at time zone 'America/Argentina/Buenos_Aires')::date, 'in', -m.quantity, 'remito_anulado', new.id,
           'Anulación remito ' || lpad(new.number::text, 8, '0'), auth.uid()
    from public.stock_movements m where m.source_type = 'remito' and m.source_id = new.id;
  end if;
  return new;
end $$;
drop trigger if exists remitos_cancel_stock_in on public.remitos;
create trigger remitos_cancel_stock_in after update of status on public.remitos for each row execute function private.remito_cancel_stock_in();
