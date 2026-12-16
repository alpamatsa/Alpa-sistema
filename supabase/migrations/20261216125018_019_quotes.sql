-- 019: presupuestos (etapa 3, ventas). Cabecera + lineas. Los numeros de Contagram se conservan.
create sequence public.quote_number_seq start 8023;

create table public.quotes (
  id            uuid primary key default gen_random_uuid(),
  number        bigint not null unique default nextval('public.quote_number_seq'),
  code          text generated always as ('PRE-' || lpad(number::text, 8, '0')) stored,
  customer_id   uuid references public.customer_profiles(party_id) on delete restrict,
  customer_name_text text,            -- como figuraba en el presupuesto (si no se pudo vincular a un cliente)
  customer_tax_id_text text,
  category_text text,
  issue_date    date not null,
  valid_until   date,
  service_from  date,
  service_to    date,
  status        text not null default 'draft' check (status in ('draft','sent','pending','accepted','rejected','expired','converted','unknown')),
  legacy_status text,
  salesperson_text text,
  price_list_text  text,
  currency_code text not null default 'ARS' references public.currencies(code),
  exchange_rate numeric(18,6),
  subtotal_gross numeric(18,2),
  discount      numeric(18,2),
  subtotal_net  numeric(18,2),
  net_untaxed   numeric(18,2),
  net_exempt    numeric(18,2),
  net_taxed     numeric(18,2),
  vat_2_5 numeric(18,2), vat_5 numeric(18,2), vat_10_5 numeric(18,2), vat_21 numeric(18,2), vat_27 numeric(18,2),
  perc_vat numeric(18,2), perc_iibb numeric(18,2), internal_taxes numeric(18,2), municipal_taxes numeric(18,2),
  total         numeric(18,2),
  tags_text text,
  payment_terms_text text,
  shipping_terms_text text,
  customer_note text,
  internal_note text,
  address_text text, locality_text text, province_text text, phone_text text, email_text text,
  created_by_text text,
  created_by    uuid references auth.users(id),
  deleted_at    timestamptz,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index quotes_customer_idx on public.quotes(customer_id);
create index quotes_issue_date_idx on public.quotes(issue_date desc);
create index quotes_status_idx on public.quotes(status);

create table public.quote_lines (
  id          uuid primary key default gen_random_uuid(),
  quote_id    uuid not null references public.quotes(id) on delete cascade,
  line_no     int not null,
  variant_id  uuid references public.product_variants(id) on delete restrict,
  code_text   text,
  description text not null,
  quantity    numeric(18,4) not null check (quantity > 0),
  unit_price  numeric(18,4) not null,
  discount_pct numeric(7,4) not null default 0,
  vat_rate    numeric(7,4) not null default 21,
  created_at  timestamptz not null default now(),
  unique (quote_id, line_no)
);

alter table public.quotes enable row level security;
alter table public.quote_lines enable row level security;
create policy quotes_read   on public.quotes for select to authenticated using ((select private.has_permission('quotes.read')));
create policy quotes_insert on public.quotes for insert to authenticated with check ((select private.has_permission('quotes.create')));
create policy quotes_update on public.quotes for update to authenticated using ((select private.has_permission('quotes.update'))) with check ((select private.has_permission('quotes.update')));
create policy quote_lines_read   on public.quote_lines for select to authenticated using ((select private.has_permission('quotes.read')));
create policy quote_lines_insert on public.quote_lines for insert to authenticated with check ((select private.has_permission('quotes.create')));
create policy quote_lines_update on public.quote_lines for update to authenticated using ((select private.has_permission('quotes.update'))) with check ((select private.has_permission('quotes.update')));
create trigger quotes_set_updated_at before update on public.quotes for each row execute function private.set_updated_at();
select private.enable_audit('public.quotes');
select private.enable_audit('public.quote_lines');

create view public.v_quote_list with (security_invoker = true) as
select q.id, q.number, q.code, q.issue_date, q.valid_until, q.service_from, q.service_to, q.status, q.legacy_status,
       q.category_text, q.customer_id, cp.code as customer_code, coalesce(pa.name, q.customer_name_text) as customer_name,
       q.customer_tax_id_text, q.salesperson_text, q.price_list_text, q.currency_code,
       q.subtotal_gross, q.discount, q.subtotal_net, q.net_untaxed, q.net_exempt, q.net_taxed,
       q.vat_2_5, q.vat_5, q.vat_10_5, q.vat_21, q.vat_27, q.perc_vat, q.perc_iibb, q.internal_taxes, q.municipal_taxes, q.total,
       q.tags_text, q.payment_terms_text, q.shipping_terms_text, q.customer_note, q.internal_note,
       q.address_text, q.locality_text, q.province_text, q.phone_text, q.email_text, q.created_by_text
from public.quotes q
left join public.customer_profiles cp on cp.party_id = q.customer_id
left join public.parties pa on pa.id = q.customer_id
where q.deleted_at is null;
revoke all on public.v_quote_list from anon;
grant select on public.v_quote_list to authenticated;
