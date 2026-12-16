-- 024: renglones de producto de las compras (vinculados a la lista de productos) y alta de compras en una sola operacion.
create table public.purchase_document_lines (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.purchase_documents(id) on delete restrict,
  line_no     int not null,
  variant_id  uuid references public.product_variants(id) on delete restrict,
  description text not null,
  quantity    numeric(18,4) not null check (quantity > 0),
  unit_cost   numeric(18,4) not null check (unit_cost >= 0),
  vat_rate    numeric(7,4) not null default 21,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index purchase_document_lines_doc_idx on public.purchase_document_lines(document_id) where deleted_at is null;
create index purchase_document_lines_variant_idx on public.purchase_document_lines(variant_id);

alter table public.purchase_document_lines enable row level security;
-- Visibilidad: la misma que el comprobante (los internos solo con purchases.read_internal; el subselect ya aplica la RLS de purchase_documents).
create policy pdl_select on public.purchase_document_lines for select to authenticated
  using ((select private.has_permission('purchases.read')) and exists (select 1 from public.purchase_documents d where d.id = document_id));
create policy pdl_insert on public.purchase_document_lines for insert to authenticated
  with check ((select private.has_permission('purchases.update')) and exists (select 1 from public.purchase_documents d where d.id = document_id));
create policy pdl_update on public.purchase_document_lines for update to authenticated
  using ((select private.has_permission('purchases.update')) and exists (select 1 from public.purchase_documents d where d.id = document_id))
  with check ((select private.has_permission('purchases.update')) and exists (select 1 from public.purchase_documents d where d.id = document_id));
create trigger purchase_document_lines_set_updated_at before update on public.purchase_document_lines for each row execute function private.set_updated_at();
select private.enable_audit('public.purchase_document_lines');

create or replace function public.create_purchase(p jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_supplier uuid := nullif(p->>'supplier_id', '')::uuid;
  v_kind text := coalesce(nullif(p->>'doc_kind', ''), 'invoice');
  v_cur text := coalesce(nullif(p->>'currency_code', ''), 'ARS');
  v_rate numeric := nullif(p->>'exchange_rate', '')::numeric;
  v_id uuid; v_code text; v_who text;
  t record;
begin
  if v_supplier is null or not exists (select 1 from public.supplier_profiles where party_id = v_supplier) then raise exception 'Elegi un proveedor.'; end if;
  if v_kind not in ('invoice', 'credit_note', 'debit_note', 'internal') then raise exception 'Tipo de comprobante no valido.'; end if;
  if v_cur not in ('ARS', 'USD') then raise exception 'Moneda no valida.'; end if;
  if v_cur = 'USD' and (v_rate is null or v_rate <= 0) then raise exception 'Para compras en dolares carga el tipo de cambio.'; end if;
  if jsonb_typeof(p->'lines') <> 'array' or jsonb_array_length(p->'lines') = 0 then raise exception 'Agrega al menos un producto.'; end if;

  create temp table tmp_purchase_lines on commit drop as
  select o.ord::int as line_no, nullif(e->>'variant_id', '')::uuid as variant_id, trim(e->>'description') as description,
         (e->>'quantity')::numeric as quantity, (e->>'unit_cost')::numeric as unit_cost,
         case when v_kind = 'internal' then 0 else coalesce((e->>'vat_rate')::numeric, 21) end as vat_rate
  from jsonb_array_elements(p->'lines') with ordinality as o(e, ord);
  if exists (select 1 from tmp_purchase_lines where coalesce(description, '') = '' or quantity is null or quantity <= 0
             or unit_cost is null or unit_cost < 0 or vat_rate not in (0, 2.5, 5, 10.5, 21, 27)) then
    raise exception 'Hay renglones con datos invalidos (descripcion, cantidad, costo o IVA).';
  end if;

  select round(sum(round(quantity * unit_cost, 2)), 2) as net,
         round(sum(round(quantity * unit_cost, 2)) filter (where vat_rate > 0), 2) as taxed,
         round(sum(round(quantity * unit_cost, 2)) filter (where vat_rate = 0), 2) as untaxed,
         round(sum(round(round(quantity * unit_cost, 2) * vat_rate / 100, 2)) filter (where vat_rate = 2.5), 2) as v25,
         round(sum(round(round(quantity * unit_cost, 2) * vat_rate / 100, 2)) filter (where vat_rate = 5), 2) as v5,
         round(sum(round(round(quantity * unit_cost, 2) * vat_rate / 100, 2)) filter (where vat_rate = 10.5), 2) as v105,
         round(sum(round(round(quantity * unit_cost, 2) * vat_rate / 100, 2)) filter (where vat_rate = 21), 2) as v21,
         round(sum(round(round(quantity * unit_cost, 2) * vat_rate / 100, 2)) filter (where vat_rate = 27), 2) as v27
    into t from tmp_purchase_lines;

  select coalesce(pr.full_name, pr.email) into v_who from public.profiles pr where pr.id = auth.uid();

  insert into public.purchase_documents(supplier_id, doc_kind, is_fiscal, invoice_type, point_of_sale, doc_number, issue_date, due_date,
    currency_code, currency_confirmed, exchange_rate, exchange_rate_source, subtotal, discount, net_untaxed, net_exempt, net_taxed,
    vat_2_5, vat_5, vat_10_5, vat_21, vat_27, perc_vat, perc_iibb, other_taxes, total, category_id, payment_method_text, internal_note,
    created_by, created_by_text)
  values (v_supplier, v_kind, v_kind <> 'internal', nullif(trim(p->>'invoice_type'), ''), nullif(trim(p->>'point_of_sale'), ''), nullif(trim(p->>'doc_number'), ''),
    coalesce(nullif(p->>'issue_date', '')::date, current_date), nullif(p->>'due_date', '')::date,
    v_cur, true, v_rate, nullif(trim(p->>'exchange_rate_source'), ''), t.net, 0, coalesce(t.untaxed, 0), 0, coalesce(t.taxed, 0),
    coalesce(t.v25, 0), coalesce(t.v5, 0), coalesce(t.v105, 0), coalesce(t.v21, 0), coalesce(t.v27, 0), 0, 0, 0,
    t.net + coalesce(t.v25, 0) + coalesce(t.v5, 0) + coalesce(t.v105, 0) + coalesce(t.v21, 0) + coalesce(t.v27, 0),
    nullif(p->>'category_id', '')::uuid, nullif(trim(p->>'payment_method_text'), ''), nullif(trim(p->>'internal_note'), ''), auth.uid(), v_who)
  returning id, code into v_id, v_code;

  insert into public.purchase_document_lines(document_id, line_no, variant_id, description, quantity, unit_cost, vat_rate)
  select v_id, line_no, variant_id, description, quantity, unit_cost, vat_rate from tmp_purchase_lines;

  return jsonb_build_object('id', v_id, 'code', v_code);
end $$;
revoke all on function public.create_purchase(jsonb) from public, anon;
grant execute on function public.create_purchase(jsonb) to authenticated;
