alter table public.purchase_document_lines add column discount_pct numeric(7,4) not null default 0 check (discount_pct >= 0 and discount_pct <= 100);

create or replace function public.create_purchase(p jsonb)
 returns jsonb
 language plpgsql
 set search_path to ''
as $function$
declare
  v_supplier uuid := nullif(p->>'supplier_id', '')::uuid;
  v_kind text := coalesce(nullif(p->>'doc_kind', ''), 'invoice');
  v_cur text := coalesce(nullif(p->>'currency_code', ''), 'ARS');
  v_rate numeric := nullif(p->>'exchange_rate', '')::numeric;
  v_mode text := coalesce(nullif(p->>'discount_mode', ''), 'amount');
  v_dval numeric := coalesce(nullif(p->>'discount_value', '')::numeric, 0);
  v_charges jsonb := coalesce(p->'charges', '[]'::jsonb);
  v_gross numeric; v_snet numeric; v_disc numeric; v_factor numeric;
  v_pv numeric := 0; v_ib numeric := 0; v_ot numeric := 0; v_in numeric := 0;
  v_id uuid; v_code text; v_who text;
  t record;
begin
  if v_supplier is null or not exists (select 1 from public.supplier_profiles where party_id = v_supplier) then raise exception 'Elegi un proveedor.'; end if;
  if v_kind not in ('invoice', 'credit_note', 'debit_note', 'internal') then raise exception 'Tipo de comprobante no valido.'; end if;
  if v_cur not in ('ARS', 'USD') then raise exception 'Moneda no valida.'; end if;
  if v_cur = 'USD' and (v_rate is null or v_rate <= 0) then raise exception 'Para compras en dolares carga el tipo de cambio.'; end if;
  if jsonb_typeof(p->'lines') <> 'array' or jsonb_array_length(p->'lines') = 0 then raise exception 'Agrega al menos un producto.'; end if;
  if v_mode not in ('amount', 'percent') or v_dval < 0 then raise exception 'Descuento no valido.'; end if;
  if jsonb_typeof(v_charges) <> 'array' then raise exception 'Formato de percepciones e impuestos no valido.'; end if;
  if exists (select 1 from jsonb_array_elements(v_charges) e left join public.purchase_charge_concepts c on c.code = e->>'concept'
             where c.code is null or coalesce((e->>'amount')::numeric, 0) <= 0) then
    raise exception 'Hay percepciones, impuestos o intereses con concepto o importe no valido.';
  end if;

  create temp table tmp_purchase_lines on commit drop as
  select o.ord::int as line_no, nullif(e->>'variant_id', '')::uuid as variant_id, trim(e->>'description') as description,
         (e->>'quantity')::numeric as quantity, (e->>'unit_cost')::numeric as unit_cost,
         coalesce(nullif(e->>'discount_pct', '')::numeric, 0) as discount_pct,
         case when v_kind = 'internal' then 0 else coalesce((e->>'vat_rate')::numeric, 21) end as vat_rate, 0::numeric as net
  from jsonb_array_elements(p->'lines') with ordinality as o(e, ord);
  if exists (select 1 from tmp_purchase_lines where coalesce(description, '') = '' or quantity is null or quantity <= 0
             or unit_cost is null or unit_cost < 0 or discount_pct < 0 or discount_pct > 100 or vat_rate not in (0, 2.5, 5, 10.5, 21, 27)) then
    raise exception 'Hay renglones con datos invalidos (descripcion, cantidad, costo, descuento o IVA).';
  end if;

  select round(sum(round(quantity * unit_cost, 2)), 2) into v_gross from tmp_purchase_lines;
  update tmp_purchase_lines set net = round(round(quantity * unit_cost, 2) * (1 - discount_pct / 100), 2);
  select round(sum(net), 2) into v_snet from tmp_purchase_lines;
  v_disc := case when v_mode = 'percent' then round(v_snet * v_dval / 100, 2) else round(v_dval, 2) end;
  if v_disc > v_snet then raise exception 'El descuento no puede ser mayor al subtotal.'; end if;
  v_factor := case when v_snet > 0 then (v_snet - v_disc) / v_snet else 1 end;
  update tmp_purchase_lines set net = round(net * v_factor, 2);

  select round(sum(net), 2) as net,
         round(sum(net) filter (where vat_rate > 0), 2) as taxed,
         round(sum(net) filter (where vat_rate = 0), 2) as untaxed,
         round(sum(round(net * vat_rate / 100, 2)) filter (where vat_rate = 2.5), 2) as v25,
         round(sum(round(net * vat_rate / 100, 2)) filter (where vat_rate = 5), 2) as v5,
         round(sum(round(net * vat_rate / 100, 2)) filter (where vat_rate = 10.5), 2) as v105,
         round(sum(round(net * vat_rate / 100, 2)) filter (where vat_rate = 21), 2) as v21,
         round(sum(round(net * vat_rate / 100, 2)) filter (where vat_rate = 27), 2) as v27
    into t from tmp_purchase_lines;

  select coalesce(sum((e->>'amount')::numeric) filter (where c.aggregate = 'perc_vat'), 0), coalesce(sum((e->>'amount')::numeric) filter (where c.aggregate = 'perc_iibb'), 0),
         coalesce(sum((e->>'amount')::numeric) filter (where c.aggregate = 'other_taxes'), 0), coalesce(sum((e->>'amount')::numeric) filter (where c.aggregate = 'interest'), 0)
    into v_pv, v_ib, v_ot, v_in
  from jsonb_array_elements(v_charges) e join public.purchase_charge_concepts c on c.code = e->>'concept';
  v_pv := round(v_pv, 2); v_ib := round(v_ib, 2); v_ot := round(v_ot, 2); v_in := round(v_in, 2);

  select coalesce(pr.full_name, pr.email) into v_who from public.profiles pr where pr.id = auth.uid();

  insert into public.purchase_documents(supplier_id, doc_kind, is_fiscal, invoice_type, point_of_sale, doc_number, issue_date, due_date,
    currency_code, currency_confirmed, exchange_rate, exchange_rate_source, subtotal, discount, net_untaxed, net_exempt, net_taxed,
    vat_2_5, vat_5, vat_10_5, vat_21, vat_27, perc_vat, perc_iibb, other_taxes, interest, total, category_id, payment_method_text, internal_note,
    created_by, created_by_text)
  values (v_supplier, v_kind, v_kind <> 'internal', nullif(trim(p->>'invoice_type'), ''), nullif(trim(p->>'point_of_sale'), ''), nullif(trim(p->>'doc_number'), ''),
    coalesce(nullif(p->>'issue_date', '')::date, current_date), nullif(p->>'due_date', '')::date,
    v_cur, true, v_rate, nullif(trim(p->>'exchange_rate_source'), ''), v_gross, v_gross - t.net, coalesce(t.untaxed, 0), 0, coalesce(t.taxed, 0),
    coalesce(t.v25, 0), coalesce(t.v5, 0), coalesce(t.v105, 0), coalesce(t.v21, 0), coalesce(t.v27, 0), v_pv, v_ib, v_ot, v_in,
    t.net + coalesce(t.v25, 0) + coalesce(t.v5, 0) + coalesce(t.v105, 0) + coalesce(t.v21, 0) + coalesce(t.v27, 0) + v_pv + v_ib + v_ot + v_in,
    nullif(p->>'category_id', '')::uuid, nullif(trim(p->>'payment_method_text'), ''), nullif(trim(p->>'internal_note'), ''), auth.uid(), v_who)
  returning id, code into v_id, v_code;

  insert into public.purchase_document_lines(document_id, line_no, variant_id, description, quantity, unit_cost, discount_pct, vat_rate)
  select v_id, line_no, variant_id, description, quantity, unit_cost, discount_pct, vat_rate from tmp_purchase_lines;

  insert into public.purchase_document_charges(document_id, line_no, concept, amount, notes)
  select v_id, o.ord::int, e->>'concept', round((e->>'amount')::numeric, 2), nullif(trim(e->>'notes'), '')
  from jsonb_array_elements(v_charges) with ordinality as o(e, ord);

  return jsonb_build_object('id', v_id, 'code', v_code);
end $function$;
