alter table public.purchase_documents add column interest numeric(18,2) not null default 0;

create table public.purchase_charge_concepts (
  code       text primary key,
  kind       text not null check (kind in ('perception','tax','interest')),
  label      text not null,
  aggregate  text not null check (aggregate in ('perc_vat','perc_iibb','other_taxes','interest')),
  sort_order int not null default 100,
  is_active  boolean not null default true
);
alter table public.purchase_charge_concepts enable row level security;
create policy purchase_charge_concepts_select on public.purchase_charge_concepts for select to authenticated using (true);

insert into public.purchase_charge_concepts (code, kind, label, aggregate, sort_order) values
  ('perc_iva', 'perception', 'Percepción IVA', 'perc_vat', 10),
  ('perc_ganancias', 'perception', 'Percepción Ganancias', 'other_taxes', 20),
  ('perc_sellos', 'perception', 'Sellos', 'other_taxes', 30),
  ('iibb_caba', 'perception', 'Percepción IIBB CABA', 'perc_iibb', 40),
  ('iibb_buenos_aires', 'perception', 'Percepción IIBB Buenos Aires', 'perc_iibb', 41),
  ('iibb_catamarca', 'perception', 'Percepción IIBB Catamarca', 'perc_iibb', 50),
  ('iibb_chaco', 'perception', 'Percepción IIBB Chaco', 'perc_iibb', 51),
  ('iibb_chubut', 'perception', 'Percepción IIBB Chubut', 'perc_iibb', 52),
  ('iibb_cordoba', 'perception', 'Percepción IIBB Córdoba', 'perc_iibb', 53),
  ('iibb_corrientes', 'perception', 'Percepción IIBB Corrientes', 'perc_iibb', 54),
  ('iibb_entre_rios', 'perception', 'Percepción IIBB Entre Ríos', 'perc_iibb', 55),
  ('iibb_formosa', 'perception', 'Percepción IIBB Formosa', 'perc_iibb', 56),
  ('iibb_jujuy', 'perception', 'Percepción IIBB Jujuy', 'perc_iibb', 57),
  ('iibb_la_pampa', 'perception', 'Percepción IIBB La Pampa', 'perc_iibb', 58),
  ('iibb_la_rioja', 'perception', 'Percepción IIBB La Rioja', 'perc_iibb', 59),
  ('iibb_mendoza', 'perception', 'Percepción IIBB Mendoza', 'perc_iibb', 60),
  ('iibb_misiones', 'perception', 'Percepción IIBB Misiones', 'perc_iibb', 61),
  ('iibb_neuquen', 'perception', 'Percepción IIBB Neuquén', 'perc_iibb', 62),
  ('iibb_rio_negro', 'perception', 'Percepción IIBB Río Negro', 'perc_iibb', 63),
  ('iibb_salta', 'perception', 'Percepción IIBB Salta', 'perc_iibb', 64),
  ('iibb_san_juan', 'perception', 'Percepción IIBB San Juan', 'perc_iibb', 65),
  ('iibb_san_luis', 'perception', 'Percepción IIBB San Luis', 'perc_iibb', 66),
  ('iibb_santa_cruz', 'perception', 'Percepción IIBB Santa Cruz', 'perc_iibb', 67),
  ('iibb_santa_fe', 'perception', 'Percepción IIBB Santa Fe', 'perc_iibb', 68),
  ('iibb_santiago_del_estero', 'perception', 'Percepción IIBB Santiago del Estero', 'perc_iibb', 69),
  ('iibb_tierra_del_fuego', 'perception', 'Percepción IIBB Tierra del Fuego', 'perc_iibb', 70),
  ('iibb_tucuman', 'perception', 'Percepción IIBB Tucumán', 'perc_iibb', 71),
  ('iibb_sin_detalle', 'perception', 'Percepción IIBB (provincia a confirmar)', 'perc_iibb', 90),
  ('imp_internos', 'tax', 'Impuestos internos', 'other_taxes', 10),
  ('imp_municipales', 'tax', 'Impuestos municipales', 'other_taxes', 20),
  ('imp_sin_detalle', 'tax', 'Otros impuestos (sin detalle)', 'other_taxes', 90),
  ('intereses', 'interest', 'Intereses', 'interest', 10);

create table public.purchase_document_charges (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.purchase_documents(id) on delete restrict,
  line_no     int not null,
  concept     text not null references public.purchase_charge_concepts(code),
  amount      numeric(18,2) not null check (amount > 0),
  notes       text,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index purchase_document_charges_doc_idx on public.purchase_document_charges (document_id);
create trigger purchase_document_charges_set_updated_at before update on public.purchase_document_charges for each row execute function private.set_updated_at();
alter table public.purchase_document_charges enable row level security;
create policy pdc_select on public.purchase_document_charges for select to authenticated
  using ((select private.has_permission('purchases.read')) and exists (select 1 from public.purchase_documents d where d.id = document_id));
create policy pdc_insert on public.purchase_document_charges for insert to authenticated
  with check (((select private.has_permission('purchases.create')) or (select private.has_permission('purchases.update'))) and exists (select 1 from public.purchase_documents d where d.id = document_id));
create policy pdc_update on public.purchase_document_charges for update to authenticated
  using ((select private.has_permission('purchases.update')) and exists (select 1 from public.purchase_documents d where d.id = document_id))
  with check ((select private.has_permission('purchases.update')) and exists (select 1 from public.purchase_documents d where d.id = document_id));
select private.enable_audit('public.purchase_document_charges');

create or replace view public.v_purchase_document_list with (security_invoker = true) as
 SELECT d.id, d.code, d.issue_date, d.due_date, d.doc_kind, d.is_fiscal, d.invoice_type, d.point_of_sale, d.doc_number, d.currency_code, d.currency_confirmed, d.total,
    d.legacy_paid, d.legacy_status, d.payment_method_text, d.products_text, d.internal_note, d.created_by_text, d.supplier_id,
    s.name AS supplier_name, sp.code AS supplier_code, pc.name AS category_name, d.category_id, d.exchange_rate, d.service_from, d.service_to,
    d.subtotal, d.discount, d.net_untaxed, d.net_exempt, d.net_taxed, d.vat_2_5, d.vat_5, d.vat_10_5, d.vat_21, d.vat_27, d.perc_vat, d.perc_iibb, d.other_taxes, d.interest
   FROM purchase_documents d
     JOIN parties s ON s.id = d.supplier_id
     JOIN supplier_profiles sp ON sp.party_id = d.supplier_id
     LEFT JOIN party_categories pc ON pc.id = d.category_id
  WHERE d.deleted_at IS NULL;

create or replace function public.set_purchase_charges(p_doc uuid, p_charges jsonb)
 returns void
 language plpgsql
 set search_path to ''
as $function$
declare v_pv numeric; v_ib numeric; v_ot numeric; v_in numeric;
begin
  if not exists (select 1 from public.purchase_documents where id = p_doc) then raise exception 'No se encontro el comprobante.'; end if;
  if p_charges is null or jsonb_typeof(p_charges) <> 'array' then raise exception 'Formato de percepciones e impuestos no valido.'; end if;
  if exists (select 1 from jsonb_array_elements(p_charges) e left join public.purchase_charge_concepts c on c.code = e->>'concept'
             where c.code is null or coalesce((e->>'amount')::numeric, 0) <= 0) then
    raise exception 'Hay percepciones, impuestos o intereses con concepto o importe no valido.';
  end if;
  update public.purchase_document_charges set deleted_at = now() where document_id = p_doc and deleted_at is null;
  insert into public.purchase_document_charges(document_id, line_no, concept, amount, notes)
  select p_doc, o.ord::int, e->>'concept', round((e->>'amount')::numeric, 2), nullif(trim(e->>'notes'), '')
  from jsonb_array_elements(p_charges) with ordinality as o(e, ord);
  select coalesce(sum(ch.amount) filter (where c.aggregate = 'perc_vat'), 0), coalesce(sum(ch.amount) filter (where c.aggregate = 'perc_iibb'), 0),
         coalesce(sum(ch.amount) filter (where c.aggregate = 'other_taxes'), 0), coalesce(sum(ch.amount) filter (where c.aggregate = 'interest'), 0)
    into v_pv, v_ib, v_ot, v_in
  from public.purchase_document_charges ch join public.purchase_charge_concepts c on c.code = ch.concept
  where ch.document_id = p_doc and ch.deleted_at is null;
  update public.purchase_documents set perc_vat = v_pv, perc_iibb = v_ib, other_taxes = v_ot, interest = v_in where id = p_doc;
end $function$;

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
  v_gross numeric; v_disc numeric; v_factor numeric;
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
         case when v_kind = 'internal' then 0 else coalesce((e->>'vat_rate')::numeric, 21) end as vat_rate, 0::numeric as net
  from jsonb_array_elements(p->'lines') with ordinality as o(e, ord);
  if exists (select 1 from tmp_purchase_lines where coalesce(description, '') = '' or quantity is null or quantity <= 0
             or unit_cost is null or unit_cost < 0 or vat_rate not in (0, 2.5, 5, 10.5, 21, 27)) then
    raise exception 'Hay renglones con datos invalidos (descripcion, cantidad, costo o IVA).';
  end if;

  select round(sum(round(quantity * unit_cost, 2)), 2) into v_gross from tmp_purchase_lines;
  v_disc := case when v_mode = 'percent' then round(v_gross * v_dval / 100, 2) else round(v_dval, 2) end;
  if v_disc > v_gross then raise exception 'El descuento no puede ser mayor al subtotal.'; end if;
  v_factor := case when v_gross > 0 then (v_gross - v_disc) / v_gross else 1 end;
  update tmp_purchase_lines set net = round(round(quantity * unit_cost, 2) * v_factor, 2);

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

  insert into public.purchase_document_lines(document_id, line_no, variant_id, description, quantity, unit_cost, vat_rate)
  select v_id, line_no, variant_id, description, quantity, unit_cost, vat_rate from tmp_purchase_lines;

  insert into public.purchase_document_charges(document_id, line_no, concept, amount, notes)
  select v_id, o.ord::int, e->>'concept', round((e->>'amount')::numeric, 2), nullif(trim(e->>'notes'), '')
  from jsonb_array_elements(v_charges) with ordinality as o(e, ord);

  return jsonb_build_object('id', v_id, 'code', v_code);
end $function$;
