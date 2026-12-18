create view public.v_purchase_line_receipts with (security_invoker = true) as
select l.id as line_id, l.document_id, coalesce(sum(m.quantity), 0)::numeric(18,4) as received
from public.purchase_document_lines l
left join public.stock_movements m on m.source_type = 'purchase' and m.source_id = l.id
where l.deleted_at is null
group by l.id, l.document_id;

create or replace function public.receive_purchase(p_doc uuid, p_lines jsonb, p_warehouse uuid default null, p_date date default null) returns jsonb
language plpgsql set search_path = '' as $$
declare d record; wh uuid; e record; l record; got numeric; entered int := 0;
  today date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  if not (select private.has_permission('purchases.update')) then raise exception 'Tu usuario no tiene permiso para recibir mercadería.'; end if;
  select * into d from public.purchase_documents where id = p_doc and deleted_at is null;
  if not found then raise exception 'No se encontró la compra.'; end if;
  if d.doc_kind = 'credit_note' then raise exception 'Una nota de crédito no recibe mercadería.'; end if;
  if jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'Indicá las cantidades recibidas.'; end if;
  wh := coalesce(p_warehouse, (select id from public.warehouses where code = 'escobar'));
  if wh is null or not exists (select 1 from public.warehouses where id = wh) then raise exception 'Elegí el depósito.'; end if;
  for e in select (x->>'line_id')::uuid as line_id, (x->>'quantity')::numeric as qty from jsonb_array_elements(p_lines) x loop
    if e.qty is null or e.qty = 0 then continue; end if;
    select * into l from public.purchase_document_lines where id = e.line_id and document_id = p_doc and deleted_at is null;
    if not found then raise exception 'Un renglón no pertenece a esta compra.'; end if;
    if l.variant_id is null then raise exception 'El renglón "%" no tiene producto vinculado: vinculalo antes de recibir.', l.description; end if;
    select coalesce(sum(quantity), 0) into got from public.stock_movements where source_type = 'purchase' and source_id = l.id;
    if e.qty < 0 and got + e.qty < 0 then raise exception 'No se puede deshacer más de lo recibido en "%".', l.description; end if;
    insert into public.stock_movements(warehouse_id, variant_id, movement_date, movement_type, quantity, source_type, source_id, notes)
    values (wh, l.variant_id, coalesce(p_date, today), case when e.qty > 0 then 'in' else 'adjustment' end, e.qty, 'purchase', l.id,
            case when e.qty > 0 then 'Compra ' else 'Corrección de recepción de compra ' end || d.code);
    entered := entered + 1;
  end loop;
  return jsonb_build_object('movements', entered);
end $$;

revoke all on function public.receive_purchase(uuid, jsonb, uuid, date) from anon, public;
grant execute on function public.receive_purchase(uuid, jsonb, uuid, date) to authenticated;
