create or replace function public.create_remito(p_sale_id uuid, p_issue_date date, p_address text, p_contact text, p_packages integer, p_notes text, p_lines jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  s public.sales%rowtype; v_id uuid; v_number bigint; it jsonb; sl public.sale_lines%rowtype;
  v_qty numeric; v_done numeric; n int := 0;
begin
  select * into s from public.sales where id = p_sale_id and deleted_at is null for update;
  if not found then raise exception 'La venta no existe o no tenes acceso.'; end if;
  if s.status = 'cancelled' then raise exception 'La venta esta anulada.'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'Elegi al menos un producto para el remito.'; end if;

  insert into public.remitos(sale_id, issue_date, delivery_address, contact_text, packages, notes)
  values (p_sale_id, coalesce(p_issue_date, current_date), nullif(trim(p_address), ''), nullif(trim(p_contact), ''), p_packages, nullif(trim(p_notes), ''))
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
end $$;
revoke all on function public.create_remito(uuid, date, text, text, integer, text, jsonb) from public, anon;
grant execute on function public.create_remito(uuid, date, text, text, integer, text, jsonb) to authenticated;