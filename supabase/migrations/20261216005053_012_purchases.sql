-- =========================================================
-- COMPRAS: pedidos, comprobantes, pagos
-- Pedido = lo que se le pide al proveedor (cantidades y colores).
-- Comprobante = factura u otro documento del pedido (un pedido puede tener varios, ej: parte facturada e interna).
-- Pago = dinero entregado, con su moneda y tipo de cambio del dia; se aplica a uno o mas comprobantes.
-- La moneda original y el tipo de cambio se guardan siempre.
-- =========================================================
create sequence public.purchase_order_code_seq;
create sequence public.purchase_document_code_seq;
create sequence public.supplier_payment_code_seq;

-- Permiso nuevo: ver comprobantes internos (no fiscales). Solo superusuario hasta que se otorgue.
insert into public.permissions (code, module, action, description)
values ('purchases.read_internal', 'purchases', 'read_internal', 'Ver comprobantes internos de compras (sin factura)');

create table public.purchase_orders (
  id                uuid primary key default gen_random_uuid(),
  code              text not null unique default ('OC-' || lpad(nextval('public.purchase_order_code_seq')::text, 5, '0')),
  supplier_id       uuid not null references public.supplier_profiles(party_id) on delete restrict,
  order_date        date not null default current_date,
  currency_code     text not null references public.currencies(code),
  status            text not null default 'draft'
                    check (status in ('draft','sent','confirmed','partially_received','received','closed','cancelled')),
  requested_by_text text,                                    -- quien lo pidio (texto libre por ahora)
  customer_id       uuid references public.customer_profiles(party_id) on delete set null,   -- para que cliente, si aplica
  notes             text,
  confirmed_by      uuid references public.profiles(id) on delete set null,
  confirmed_at      timestamptz,
  created_by        uuid references public.profiles(id) on delete set null,
  deleted_at        timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);
create index purchase_orders_supplier_idx  on public.purchase_orders (supplier_id, order_date desc);
create index purchase_orders_customer_idx  on public.purchase_orders (customer_id);
create index purchase_orders_confirmed_idx on public.purchase_orders (confirmed_by);
create index purchase_orders_created_idx   on public.purchase_orders (created_by);
create index purchase_orders_currency_idx  on public.purchase_orders (currency_code);

create table public.purchase_order_lines (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.purchase_orders(id) on delete restrict,
  variant_id  uuid references public.product_variants(id) on delete restrict,
  description text,                                           -- si no hay variante cargada
  quantity    numeric(18,4) not null check (quantity > 0),
  unit_id     uuid references public.units(id),
  unit_price  numeric(18,4) check (unit_price is null or unit_price >= 0),   -- en la moneda del pedido
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (variant_id is not null or description is not null)
);
create index purchase_order_lines_order_idx   on public.purchase_order_lines (order_id);
create index purchase_order_lines_variant_idx on public.purchase_order_lines (variant_id);
create index purchase_order_lines_unit_idx    on public.purchase_order_lines (unit_id);

create table public.purchase_documents (
  id               uuid primary key default gen_random_uuid(),
  code             text not null unique default ('CMP-' || lpad(nextval('public.purchase_document_code_seq')::text, 6, '0')),
  order_id         uuid references public.purchase_orders(id) on delete restrict,
  supplier_id      uuid not null references public.supplier_profiles(party_id) on delete restrict,
  doc_kind         text not null default 'invoice' check (doc_kind in ('invoice','credit_note','debit_note','internal')),
  is_fiscal        boolean not null default true,              -- false = comprobante interno (sin factura)
  invoice_type     text,                                       -- A, B, C...
  point_of_sale    text,
  doc_number       text,
  issue_date       date not null,
  due_date         date,
  service_from     date,
  service_to       date,
  currency_code    text not null references public.currencies(code),
  currency_confirmed boolean not null default true,            -- false = la moneda original no figuraba en el archivo de origen
  exchange_rate    numeric(18,6) check (exchange_rate is null or exchange_rate > 0),   -- pesos por 1 unidad de la moneda, a la fecha del comprobante
  exchange_rate_source text,
  subtotal         numeric(18,2) not null default 0,
  discount         numeric(18,2) not null default 0,
  net_untaxed      numeric(18,2) not null default 0,           -- no gravado
  net_exempt       numeric(18,2) not null default 0,
  net_taxed        numeric(18,2) not null default 0,
  vat_2_5          numeric(18,2) not null default 0,
  vat_5            numeric(18,2) not null default 0,
  vat_10_5         numeric(18,2) not null default 0,
  vat_21           numeric(18,2) not null default 0,
  vat_27           numeric(18,2) not null default 0,
  perc_vat         numeric(18,2) not null default 0,
  perc_iibb        numeric(18,2) not null default 0,
  other_taxes      numeric(18,2) not null default 0,           -- internos + municipales + sellos
  total            numeric(18,2) not null,
  category_id      uuid references public.party_categories(id) on delete set null,
  products_text    text,                                       -- productos como texto (historial sin detalle)
  payment_method_text text,
  legacy_paid      numeric(18,2),                              -- pagado segun el sistema de origen (sin fechas de pago)
  legacy_status    text,
  internal_note    text,
  created_by_text  text,
  created_by       uuid references public.profiles(id) on delete set null,
  deleted_at       timestamptz,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (is_fiscal = (doc_kind <> 'internal'))   -- interno <=> no fiscal
);
comment on table public.purchase_documents is 'Comprobantes de compra. Los internos (is_fiscal=false) solo los ve quien tenga purchases.read_internal. IVA alicuota != credito fiscal computable (a validar con el contador).';
create index purchase_documents_supplier_idx on public.purchase_documents (supplier_id, issue_date desc);
create index purchase_documents_order_idx    on public.purchase_documents (order_id);
create index purchase_documents_category_idx on public.purchase_documents (category_id);
create index purchase_documents_currency_idx on public.purchase_documents (currency_code);
create index purchase_documents_created_idx  on public.purchase_documents (created_by);
create index purchase_documents_issue_idx    on public.purchase_documents (issue_date desc);

create table public.supplier_payments (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique default ('PAG-' || lpad(nextval('public.supplier_payment_code_seq')::text, 6, '0')),
  supplier_id    uuid not null references public.supplier_profiles(party_id) on delete restrict,
  paid_at        date not null,
  currency_code  text not null references public.currencies(code),
  amount         numeric(18,2) not null check (amount > 0),
  exchange_rate  numeric(18,6) check (exchange_rate is null or exchange_rate > 0),   -- pesos por 1 unidad de la moneda, el dia del pago
  exchange_rate_source text,
  method_text    text,
  notes          text,
  created_by     uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index supplier_payments_supplier_idx on public.supplier_payments (supplier_id, paid_at desc);
create index supplier_payments_currency_idx on public.supplier_payments (currency_code);
create index supplier_payments_created_idx  on public.supplier_payments (created_by);

-- Un pago puede cancelar varios comprobantes y un comprobante puede pagarse en varios pagos.
-- amount_applied va en la moneda del COMPROBANTE (ej: un pago en pesos cancela X dolares).
create table public.payment_allocations (
  id             uuid primary key default gen_random_uuid(),
  payment_id     uuid not null references public.supplier_payments(id) on delete restrict,
  document_id    uuid not null references public.purchase_documents(id) on delete restrict,
  amount_applied numeric(18,2) not null check (amount_applied > 0),
  created_at     timestamptz not null default now(),
  unique (payment_id, document_id)
);
create index payment_allocations_document_idx on public.payment_allocations (document_id);

create trigger purchase_orders_set_updated_at      before update on public.purchase_orders      for each row execute function private.set_updated_at();
create trigger purchase_order_lines_set_updated_at before update on public.purchase_order_lines for each row execute function private.set_updated_at();
create trigger purchase_documents_set_updated_at   before update on public.purchase_documents   for each row execute function private.set_updated_at();
create trigger supplier_payments_set_updated_at    before update on public.supplier_payments    for each row execute function private.set_updated_at();

-- =========================================================
-- RLS
-- =========================================================
alter table public.purchase_orders      enable row level security;
alter table public.purchase_order_lines enable row level security;
alter table public.purchase_documents   enable row level security;
alter table public.supplier_payments    enable row level security;
alter table public.payment_allocations  enable row level security;

create policy purchase_orders_select on public.purchase_orders for select to authenticated using ((select private.has_permission('purchases.read')));
create policy purchase_orders_insert on public.purchase_orders for insert to authenticated with check ((select private.has_permission('purchases.create')));
create policy purchase_orders_update on public.purchase_orders for update to authenticated
  using ((select private.has_permission('purchases.update'))) with check ((select private.has_permission('purchases.update')));

create policy purchase_order_lines_select on public.purchase_order_lines for select to authenticated using ((select private.has_permission('purchases.read')));
create policy purchase_order_lines_insert on public.purchase_order_lines for insert to authenticated with check ((select private.has_permission('purchases.create')));
create policy purchase_order_lines_update on public.purchase_order_lines for update to authenticated
  using ((select private.has_permission('purchases.update'))) with check ((select private.has_permission('purchases.update')));

-- Comprobantes internos: visibles solo con purchases.read_internal
create policy purchase_documents_select on public.purchase_documents for select to authenticated
  using ((select private.has_permission('purchases.read'))
         and (is_fiscal or (select private.has_permission('purchases.read_internal'))));
create policy purchase_documents_insert on public.purchase_documents for insert to authenticated
  with check ((select private.has_permission('purchases.create'))
              and (is_fiscal or (select private.has_permission('purchases.read_internal'))));
create policy purchase_documents_update on public.purchase_documents for update to authenticated
  using ((select private.has_permission('purchases.update'))
         and (is_fiscal or (select private.has_permission('purchases.read_internal'))))
  with check ((select private.has_permission('purchases.update'))
              and (is_fiscal or (select private.has_permission('purchases.read_internal'))));

create policy supplier_payments_select on public.supplier_payments for select to authenticated using ((select private.has_permission('payments.read')));
create policy supplier_payments_insert on public.supplier_payments for insert to authenticated with check ((select private.has_permission('payments.create')));
create policy supplier_payments_update on public.supplier_payments for update to authenticated
  using ((select private.has_permission('payments.update'))) with check ((select private.has_permission('payments.update')));

create policy payment_allocations_select on public.payment_allocations for select to authenticated using ((select private.has_permission('payments.read')));
create policy payment_allocations_insert on public.payment_allocations for insert to authenticated with check ((select private.has_permission('payments.create')));
-- sin policy de delete/update: los pagos aplicados no se borran; se corrigen con un movimiento nuevo

-- =========================================================
-- SALDO POR COMPROBANTE (en la moneda del comprobante)
-- =========================================================
create view public.v_purchase_document_balance with (security_invoker = true) as
select d.id as document_id, d.code, d.supplier_id, d.issue_date, d.currency_code, d.total,
       coalesce(sum(a.amount_applied), 0) as applied,
       d.total - coalesce(sum(a.amount_applied), 0) as balance
from public.purchase_documents d
left join public.payment_allocations a on a.document_id = d.id
where d.deleted_at is null
group by d.id;

-- =========================================================
-- AUDITORIA
-- =========================================================
select private.enable_audit('public.purchase_orders');
select private.enable_audit('public.purchase_order_lines');
select private.enable_audit('public.purchase_documents');
select private.enable_audit('public.supplier_payments');
select private.enable_audit('public.payment_allocations');
