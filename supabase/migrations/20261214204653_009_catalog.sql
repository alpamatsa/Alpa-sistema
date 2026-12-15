-- =========================================================
-- PRODUCTOS (base) Y VARIANTES
-- Producto = "Deck KM". Variante = color / calidad / terminacion, con su codigo 2024-XXXX.
-- Medidas y peso viven en el producto y la variante puede sobrescribirlos.
-- =========================================================
create sequence public.product_code_seq;
create sequence public.variant_code_seq start with 2000;   -- los codigos existentes (2024-1xxx / 2026-19xx) se importan tal cual

create table public.products (
  id                   uuid primary key default gen_random_uuid(),
  code                 text not null unique default ('PRD-' || lpad(nextval('public.product_code_seq')::text, 4, '0')),
  name                 text not null check (btrim(name) <> ''),
  description          text,
  kind                 text not null default 'product' check (kind in ('product','service')),
  category_id          uuid references public.product_categories(id) on delete set null,
  brand_id             uuid references public.brands(id) on delete set null,
  default_supplier_id  uuid references public.supplier_profiles(party_id) on delete set null,  -- null = produccion/servicio propio
  -- unidades (la de compra puede diferir de la de venta y la de stock)
  stock_unit_id        uuid references public.units(id),
  sale_unit_id         uuid references public.units(id),
  purchase_unit_id     uuid references public.units(id),
  piece_unit_id        uuid references public.units(id),      -- tipo de pieza fisica: barra, tabla, caja...
  -- medidas y peso para el flete (milimetros y kilogramos)
  length_mm            numeric(12,2) check (length_mm is null or length_mm > 0),
  width_mm             numeric(12,2) check (width_mm is null or width_mm > 0),
  thickness_mm         numeric(12,2) check (thickness_mm is null or thickness_mm > 0),
  weight_kg            numeric(12,4) check (weight_kg is null or weight_kg >= 0),
  weight_basis         text check (weight_basis in ('piece','linear_m','m2','box')),   -- a que se refiere weight_kg
  pieces_per_m2        numeric(12,4) check (pieces_per_m2 is null or pieces_per_m2 > 0),
  pieces_per_box       numeric(12,4) check (pieces_per_box is null or pieces_per_box > 0),
  m2_per_box           numeric(12,4) check (m2_per_box is null or m2_per_box > 0),
  vat_rate_sale_id     uuid references public.vat_rates(id),
  vat_rate_purchase_id uuid references public.vat_rates(id),
  is_active            boolean not null default true,
  deleted_at           timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index products_category_idx   on public.products (category_id);
create index products_brand_idx      on public.products (brand_id);
create index products_supplier_idx   on public.products (default_supplier_id);
create index products_stock_unit_idx on public.products (stock_unit_id);
create index products_sale_unit_idx  on public.products (sale_unit_id);
create index products_buy_unit_idx   on public.products (purchase_unit_id);
create index products_piece_unit_idx on public.products (piece_unit_id);
create index products_vat_sale_idx   on public.products (vat_rate_sale_id);
create index products_vat_buy_idx    on public.products (vat_rate_purchase_id);
create index products_name_trgm_idx  on public.products using gin (private.norm_text(name) extensions.gin_trgm_ops);

create table public.product_variants (
  id             uuid primary key default gen_random_uuid(),
  product_id     uuid not null references public.products(id) on delete restrict,
  code           text not null unique default (to_char(current_date, 'YYYY') || '-' || nextval('public.variant_code_seq')::text),
  name           text not null check (btrim(name) <> ''),    -- nombre completo, ej: "Deck WPC MW Incienso"
  color          text,
  quality        text,
  finish         text,
  attributes     jsonb not null default '{}'::jsonb,         -- atributos extra sin rediseñar tablas
  supplier_sku   text,                                       -- codigo del proveedor
  barcode        text,
  status         text not null default 'review' check (status in ('active','inactive','review')),
  -- sobrescrituras opcionales (null = hereda del producto)
  length_mm      numeric(12,2) check (length_mm is null or length_mm > 0),
  width_mm       numeric(12,2) check (width_mm is null or width_mm > 0),
  thickness_mm   numeric(12,2) check (thickness_mm is null or thickness_mm > 0),
  weight_kg      numeric(12,4) check (weight_kg is null or weight_kg >= 0),
  deleted_at     timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index product_variants_product_idx on public.product_variants (product_id);
create unique index product_variants_barcode_uidx on public.product_variants (barcode) where barcode is not null and deleted_at is null;
create index product_variants_name_trgm_idx on public.product_variants using gin (private.norm_text(name) extensions.gin_trgm_ops);
comment on column public.product_variants.status is 'review = pendiente de revision (ej: productos de Contagram sin estado confiable). No se asume activo ni inactivo.';

-- Que proveedor ofrece cada variante
create table public.supplier_products (
  id                uuid primary key default gen_random_uuid(),
  supplier_id       uuid not null references public.supplier_profiles(party_id) on delete restrict,
  variant_id        uuid not null references public.product_variants(id) on delete restrict,
  supplier_sku      text,
  purchase_unit_id  uuid references public.units(id),
  is_preferred      boolean not null default false,
  lead_time_days    integer check (lead_time_days is null or lead_time_days >= 0),
  notes             text,
  is_active         boolean not null default true,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (supplier_id, variant_id)
);
create index supplier_products_variant_idx on public.supplier_products (variant_id);
create index supplier_products_unit_idx    on public.supplier_products (purchase_unit_id);

-- Conversiones de unidades por producto: 1 [from] = factor [to]  (ej: 1 m2 = 3 tablas)
create table public.unit_conversions (
  id            uuid primary key default gen_random_uuid(),
  product_id    uuid references public.products(id) on delete restrict,   -- null = conversion general (kg -> t)
  from_unit_id  uuid not null references public.units(id),
  to_unit_id    uuid not null references public.units(id),
  factor        numeric(24,10) not null check (factor > 0),
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (from_unit_id <> to_unit_id),
  unique nulls not distinct (product_id, from_unit_id, to_unit_id)
);
create index unit_conversions_from_idx on public.unit_conversions (from_unit_id);
create index unit_conversions_to_idx   on public.unit_conversions (to_unit_id);

create trigger products_set_updated_at          before update on public.products          for each row execute function private.set_updated_at();
create trigger product_variants_set_updated_at  before update on public.product_variants  for each row execute function private.set_updated_at();
create trigger supplier_products_set_updated_at before update on public.supplier_products for each row execute function private.set_updated_at();
create trigger unit_conversions_set_updated_at  before update on public.unit_conversions  for each row execute function private.set_updated_at();

-- =========================================================
-- VISTA: variante con medidas y peso efectivos (lo que usa logistica para el flete)
-- =========================================================
create view public.product_variants_effective with (security_invoker = true) as
select
  v.id                                   as variant_id,
  v.code,
  v.name,
  v.status,
  v.color, v.quality, v.finish,
  p.id                                   as product_id,
  p.name                                 as product_name,
  p.kind,
  p.category_id, p.brand_id, p.default_supplier_id,
  coalesce(v.length_mm,    p.length_mm)    as length_mm,
  coalesce(v.width_mm,     p.width_mm)     as width_mm,
  coalesce(v.thickness_mm, p.thickness_mm) as thickness_mm,
  coalesce(v.weight_kg,    p.weight_kg)    as weight_kg,
  p.weight_basis, p.pieces_per_m2, p.pieces_per_box, p.m2_per_box,
  p.stock_unit_id, p.sale_unit_id, p.purchase_unit_id, p.piece_unit_id,
  p.vat_rate_sale_id, p.vat_rate_purchase_id
from public.product_variants v
join public.products p on p.id = v.product_id
where v.deleted_at is null and p.deleted_at is null;

-- =========================================================
-- RLS
-- =========================================================
alter table public.products          enable row level security;
alter table public.product_variants  enable row level security;
alter table public.supplier_products enable row level security;
alter table public.unit_conversions  enable row level security;

create policy products_select on public.products for select to authenticated using ((select private.has_permission('products.read')));
create policy products_insert on public.products for insert to authenticated with check ((select private.has_permission('products.create')));
create policy products_update on public.products for update to authenticated
  using ((select private.has_permission('products.update'))) with check ((select private.has_permission('products.update')));

create policy product_variants_select on public.product_variants for select to authenticated using ((select private.has_permission('products.read')));
create policy product_variants_insert on public.product_variants for insert to authenticated with check ((select private.has_permission('products.create')));
create policy product_variants_update on public.product_variants for update to authenticated
  using ((select private.has_permission('products.update'))) with check ((select private.has_permission('products.update')));

create policy supplier_products_select on public.supplier_products for select to authenticated using ((select private.has_permission('products.read')));
create policy supplier_products_insert on public.supplier_products for insert to authenticated with check ((select private.has_permission('products.create')));
create policy supplier_products_update on public.supplier_products for update to authenticated
  using ((select private.has_permission('products.update'))) with check ((select private.has_permission('products.update')));

create policy unit_conversions_select on public.unit_conversions for select to authenticated using ((select private.has_permission('products.read')));
create policy unit_conversions_insert on public.unit_conversions for insert to authenticated with check ((select private.has_permission('products.create')));
create policy unit_conversions_update on public.unit_conversions for update to authenticated
  using ((select private.has_permission('products.update'))) with check ((select private.has_permission('products.update')));

-- =========================================================
-- AUDITORIA
-- =========================================================
select private.enable_audit('public.products');
select private.enable_audit('public.product_variants');
select private.enable_audit('public.supplier_products');
select private.enable_audit('public.unit_conversions');
