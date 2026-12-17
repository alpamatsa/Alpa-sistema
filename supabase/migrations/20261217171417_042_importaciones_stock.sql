-- Importaciones: crear el producto desde un renglón libre e ingresar el stock en el Depósito Escobar al recibir.
-- Los códigos del producto y de la variante los genera la base (PRD-#### y AAAA-####), igual que el resto del catálogo.
alter table public.import_shipments add column if not exists stock_received_at timestamptz, add column if not exists stock_received_by uuid;
alter table public.import_shipment_items add column if not exists stock_moved_at timestamptz;

create or replace function public.create_product_from_import_item(p_item uuid) returns uuid
language plpgsql set search_path = '' as $$
declare it record; pid uuid; vid uuid; vcode text;
begin
  select * into it from public.import_shipment_items where id = p_item and deleted_at is null for update;
  if not found then raise exception 'No se encontró el renglón.'; end if;
  if it.variant_id is not null then raise exception 'Este renglón ya tiene un producto vinculado.'; end if;
  insert into public.products(name, kind) values (left(it.description, 200), 'product') returning id into pid;
  insert into public.product_variants(product_id, name, status) values (pid, left(it.description, 200), 'review') returning id, code into vid, vcode;
  update public.import_shipment_items set variant_id = vid, code_text = vcode where id = p_item;
  return vid;
end $$;

create or replace function public.receive_import_shipment(p_id uuid) returns jsonb
language plpgsql set search_path = '' as $$
declare s record; wh uuid; it record; entered int := 0; pending int := 0; today date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  select * into s from public.import_shipments where id = p_id and deleted_at is null for update;
  if not found then raise exception 'No se encontró la importación.'; end if;
  if s.status <> 'EN_DEPOSITO' then raise exception 'La importación tiene que estar En depósito para ingresar el stock.'; end if;
  select id into wh from public.warehouses where code = 'escobar';
  if wh is null then raise exception 'No existe el Depósito Escobar.'; end if;
  for it in select i.*, c.landed_unit_ars from public.import_shipment_items i left join public.v_import_item_costs c on c.id = i.id
            where i.shipment_id = p_id and i.deleted_at is null and i.stock_moved_at is null order by i.line_no loop
    if it.variant_id is null then pending := pending + 1; continue; end if;
    insert into public.stock_movements(warehouse_id, variant_id, movement_date, movement_type, quantity, source_type, source_id, notes)
    values (wh, it.variant_id, coalesce(s.arrival_date, today), 'in', it.quantity, 'import', p_id,
            'IMP-' || lpad(s.number::text, 4, '0') || case when it.landed_unit_ars is null then '' else ' · costo final unitario $ ' || round(it.landed_unit_ars, 2)::text end);
    update public.import_shipment_items set stock_moved_at = now() where id = it.id;
    entered := entered + 1;
  end loop;
  if pending = 0 then update public.import_shipments set stock_received_at = now(), stock_received_by = auth.uid() where id = p_id; end if;
  return jsonb_build_object('entered', entered, 'pending', pending);
end $$;

revoke all on function public.create_product_from_import_item(uuid), public.receive_import_shipment(uuid) from anon, public;
grant execute on function public.create_product_from_import_item(uuid), public.receive_import_shipment(uuid) to authenticated;
