-- 021: alta de presupuestos en una sola operacion (cabecera + lineas), con los totales calculados en la base.
-- Corre con los permisos de quien llama (RLS): hace falta quotes.create.
create or replace function public.create_quote(p jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_customer uuid := nullif(p->>'customer_id', '')::uuid;
  v_party record;
  v_id uuid;
  v_number bigint;
  v_who text;
  t record;
begin
  if v_customer is null then raise exception 'Elegi un cliente.'; end if;
  select pl.name, pl.cuit, pl.street, pl.locality, pl.province,
         coalesce(pl.contact_mobile, pl.contact_phone) as phone, pl.contact_email as email
    into v_party from public.v_party_list pl where pl.party_id = v_customer and pl.is_customer;
  if not found then raise exception 'El cliente no existe o no tenes acceso.'; end if;
  if jsonb_typeof(p->'lines') <> 'array' or jsonb_array_length(p->'lines') = 0 then raise exception 'Agrega al menos un producto.'; end if;

  select coalesce(pr.full_name, pr.email) into v_who from public.profiles pr where pr.id = auth.uid();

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

  insert into public.quotes(customer_id, customer_name_text, customer_tax_id_text, category_text, issue_date, valid_until,
    status, legacy_status, salesperson_text, currency_code,
    subtotal_gross, discount, subtotal_net, net_untaxed, net_exempt, net_taxed, vat_2_5, vat_5, vat_10_5, vat_21, vat_27,
    perc_vat, perc_iibb, internal_taxes, municipal_taxes, total,
    payment_terms_text, shipping_terms_text, customer_note, internal_note,
    address_text, locality_text, province_text, phone_text, email_text, created_by, created_by_text)
  values (v_customer, v_party.name, v_party.cuit, nullif(trim(p->>'category'), ''),
    coalesce(nullif(p->>'issue_date', '')::date, current_date), nullif(p->>'valid_until', '')::date,
    'pending', null, nullif(trim(p->>'salesperson'), ''), 'ARS',
    t.gross, t.gross - t.net, t.net, coalesce(t.untaxed, 0), 0, coalesce(t.taxed, 0),
    coalesce(t.v25, 0), coalesce(t.v5, 0), coalesce(t.v105, 0), coalesce(t.v21, 0), coalesce(t.v27, 0),
    0, 0, 0, 0, t.net + coalesce(t.v25, 0) + coalesce(t.v5, 0) + coalesce(t.v105, 0) + coalesce(t.v21, 0) + coalesce(t.v27, 0),
    nullif(trim(p->>'payment_terms'), ''), nullif(trim(p->>'shipping_terms'), ''), nullif(trim(p->>'customer_note'), ''), nullif(trim(p->>'internal_note'), ''),
    v_party.street, v_party.locality, v_party.province, v_party.phone, v_party.email, auth.uid(), v_who)
  returning id, number into v_id, v_number;

  insert into public.quote_lines(quote_id, line_no, variant_id, code_text, description, quantity, unit_price, discount_pct, vat_rate)
  select v_id, line_no, variant_id, code_text, description, quantity, unit_price, discount_pct, vat_rate from tmp_quote_lines;

  return jsonb_build_object('id', v_id, 'number', v_number);
end $$;
revoke all on function public.create_quote(jsonb) from public, anon;
grant execute on function public.create_quote(jsonb) to authenticated;
