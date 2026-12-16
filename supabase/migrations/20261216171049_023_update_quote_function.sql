-- 023: edicion de presupuestos en una sola operacion. Con lineas: reemplaza el detalle y recalcula totales.
-- Sin lineas en el pedido: solo actualiza datos de cabecera (para los importados de Contagram, que no tienen detalle).
create policy quote_lines_delete on public.quote_lines for delete to authenticated using ((select private.has_permission('quotes.update')));

create or replace function public.update_quote(p jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid := nullif(p->>'id', '')::uuid;
  q record; v_party record; t record;
  v_customer uuid;
  v_status text := nullif(p->>'status', '');
  v_lines boolean := jsonb_typeof(p->'lines') = 'array' and jsonb_array_length(p->'lines') > 0;
begin
  select * into q from public.quotes where id = v_id and deleted_at is null;
  if not found then raise exception 'No se encontro el presupuesto o no tenes acceso.'; end if;
  if q.status = 'converted' and (v_status is not null and v_status <> 'converted') then
    raise exception 'Un presupuesto convertido en venta no cambia de estado desde aca.'; end if;
  if v_status is not null and v_status not in ('draft', 'pending', 'accepted', 'rejected', 'expired', 'converted') then
    raise exception 'Estado no valido.'; end if;
  if v_status = 'converted' and q.status <> 'converted' then
    raise exception 'La conversion a venta todavia no esta disponible.'; end if;

  v_customer := coalesce(nullif(p->>'customer_id', '')::uuid, q.customer_id);
  if v_customer is distinct from q.customer_id then
    select pl.name, pl.cuit, pl.street, pl.locality, pl.province, coalesce(pl.contact_mobile, pl.contact_phone) as phone, pl.contact_email as email
      into v_party from public.v_party_list pl where pl.party_id = v_customer and pl.is_customer;
    if not found then raise exception 'El cliente no existe o no tenes acceso.'; end if;
    update public.quotes set customer_id = v_customer, customer_name_text = v_party.name, customer_tax_id_text = v_party.cuit,
      address_text = v_party.street, locality_text = v_party.locality, province_text = v_party.province, phone_text = v_party.phone, email_text = v_party.email
    where id = v_id;
  end if;

  update public.quotes set
    issue_date = coalesce(nullif(p->>'issue_date', '')::date, issue_date),
    valid_until = case when p ? 'valid_until' then nullif(p->>'valid_until', '')::date else valid_until end,
    category_text = case when p ? 'category' then nullif(trim(p->>'category'), '') else category_text end,
    salesperson_text = case when p ? 'salesperson' then nullif(trim(p->>'salesperson'), '') else salesperson_text end,
    payment_terms_text = case when p ? 'payment_terms' then nullif(trim(p->>'payment_terms'), '') else payment_terms_text end,
    shipping_terms_text = case when p ? 'shipping_terms' then nullif(trim(p->>'shipping_terms'), '') else shipping_terms_text end,
    customer_note = case when p ? 'customer_note' then nullif(trim(p->>'customer_note'), '') else customer_note end,
    internal_note = case when p ? 'internal_note' then nullif(trim(p->>'internal_note'), '') else internal_note end,
    status = coalesce(v_status, status)
  where id = v_id;

  if v_lines then
    create temp table tmp_quote_lines on commit drop as
    select o.ord::int as line_no, nullif(e->>'variant_id', '')::uuid as variant_id, nullif(trim(e->>'code'), '') as code_text,
           trim(e->>'description') as description, (e->>'quantity')::numeric as quantity, (e->>'unit_price')::numeric as unit_price,
           coalesce((e->>'discount_pct')::numeric, 0) as discount_pct, coalesce((e->>'vat_rate')::numeric, 21) as vat_rate
    from jsonb_array_elements(p->'lines') with ordinality as o(e, ord);
    if exists (select 1 from tmp_quote_lines where coalesce(description, '') = '' or quantity is null or quantity <= 0
               or unit_price is null or unit_price < 0 or discount_pct < 0 or discount_pct > 100
               or vat_rate not in (0, 2.5, 5, 10.5, 21, 27)) then
      raise exception 'Hay lineas con datos invalidos (descripcion, cantidad, precio, bonificacion o IVA).';
    end if;
    select round(sum(quantity * unit_price), 2) as gross,
           round(sum(round(quantity * unit_price * (1 - discount_pct / 100), 2)), 2) as net,
           round(sum(round(quantity * unit_price * (1 - discount_pct / 100), 2)) filter (where vat_rate > 0), 2) as taxed,
           round(sum(round(quantity * unit_price * (1 - discount_pct / 100), 2)) filter (where vat_rate = 0), 2) as untaxed,
           round(sum(round(round(quantity * unit_price * (1 - discount_pct / 100), 2) * vat_rate / 100, 2)) filter (where vat_rate = 2.5), 2) as v25,
           round(sum(round(round(quantity * unit_price * (1 - discount_pct / 100), 2) * vat_rate / 100, 2)) filter (where vat_rate = 5), 2) as v5,
           round(sum(round(round(quantity * unit_price * (1 - discount_pct / 100), 2) * vat_rate / 100, 2)) filter (where vat_rate = 10.5), 2) as v105,
           round(sum(round(round(quantity * unit_price * (1 - discount_pct / 100), 2) * vat_rate / 100, 2)) filter (where vat_rate = 21), 2) as v21,
           round(sum(round(round(quantity * unit_price * (1 - discount_pct / 100), 2) * vat_rate / 100, 2)) filter (where vat_rate = 27), 2) as v27
      into t from tmp_quote_lines;

    delete from public.quote_lines where quote_id = v_id;
    insert into public.quote_lines(quote_id, line_no, variant_id, code_text, description, quantity, unit_price, discount_pct, vat_rate)
    select v_id, line_no, variant_id, code_text, description, quantity, unit_price, discount_pct, vat_rate from tmp_quote_lines;

    update public.quotes set subtotal_gross = t.gross, discount = t.gross - t.net, subtotal_net = t.net,
      net_untaxed = coalesce(t.untaxed, 0), net_exempt = 0, net_taxed = coalesce(t.taxed, 0),
      vat_2_5 = coalesce(t.v25, 0), vat_5 = coalesce(t.v5, 0), vat_10_5 = coalesce(t.v105, 0), vat_21 = coalesce(t.v21, 0), vat_27 = coalesce(t.v27, 0),
      total = t.net + coalesce(t.v25, 0) + coalesce(t.v5, 0) + coalesce(t.v105, 0) + coalesce(t.v21, 0) + coalesce(t.v27, 0)
    where id = v_id;
  end if;
  return jsonb_build_object('id', v_id);
end $$;
revoke all on function public.update_quote(jsonb) from public, anon;
grant execute on function public.update_quote(jsonb) to authenticated;
