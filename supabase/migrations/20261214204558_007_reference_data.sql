-- =========================================================
-- NORMALIZACION DE TEXTO (busqueda y deteccion de duplicados)
-- =========================================================
create or replace function private.norm_text(p text)
returns text
language sql immutable parallel safe
set search_path = ''
as $$
  select lower(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p, '')));
$$;
grant execute on function private.norm_text(text) to authenticated, service_role;

-- =========================================================
-- MONEDAS Y TIPOS DE CAMBIO (la moneda original se guarda siempre; nunca se reconvierten historicos)
-- =========================================================
create table public.currencies (
  code        text primary key check (code ~ '^[A-Z]{3}$'),
  name        text not null,
  symbol      text not null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create table public.exchange_rates (
  id             uuid primary key default gen_random_uuid(),
  currency_code  text not null references public.currencies(code),
  rate           numeric(18,6) not null check (rate > 0),   -- pesos argentinos por 1 unidad de la moneda
  rate_date      date not null,
  source         text not null,                             -- ej: 'BNA vendedor', 'manual'
  notes          text,
  created_by     uuid references public.profiles(id) on delete set null,
  created_at     timestamptz not null default now(),
  check (currency_code <> 'ARS'),
  unique (currency_code, rate_date, source)
);
create index exchange_rates_currency_date_idx on public.exchange_rates (currency_code, rate_date desc);
create index exchange_rates_created_by_idx    on public.exchange_rates (created_by);
comment on table public.exchange_rates is 'Historial de tipos de cambio. Se agregan filas nuevas; no se editan.';

-- =========================================================
-- UNIDADES
-- =========================================================
create table public.units (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[a-z0-9_]+$'),
  name        text not null,
  symbol      text,
  kind        text not null check (kind in ('count','length','area','volume','mass','package','piece','service')),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- =========================================================
-- IVA (alicuota configurable; el credito fiscal computable va en cada factura, no aca)
-- =========================================================
create table public.vat_rates (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique,
  name        text not null,
  rate        numeric(5,2) not null check (rate >= 0 and rate <= 100),
  kind        text not null check (kind in ('gravado','exento','no_gravado')),
  is_default  boolean not null default false,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (kind = 'gravado' or rate = 0)
);
create unique index vat_rates_single_default_idx on public.vat_rates (is_default) where is_default;

-- =========================================================
-- CATEGORIAS, MARCAS
-- =========================================================
create table public.product_categories (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[a-z0-9_]+$'),
  name        text not null,
  parent_id   uuid references public.product_categories(id) on delete restrict,
  sort_order  integer not null default 0,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  check (parent_id is null or parent_id <> id)
);
create index product_categories_parent_idx on public.product_categories (parent_id);

create table public.brands (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  code        text unique check (code is null or code ~ '^[A-Z0-9]{2,6}$'),   -- sigla usada en los codigos (MW, KM, STA, SL)
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create unique index brands_name_uidx on public.brands (private.norm_text(name));

create table public.party_categories (
  id          uuid primary key default gen_random_uuid(),
  code        text not null unique check (code ~ '^[a-z0-9_]+$'),
  name        text not null,
  applies_to  text not null check (applies_to in ('supplier','customer')),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

create trigger units_set_updated_at              before update on public.units              for each row execute function private.set_updated_at();
create trigger vat_rates_set_updated_at          before update on public.vat_rates          for each row execute function private.set_updated_at();
create trigger product_categories_set_updated_at before update on public.product_categories for each row execute function private.set_updated_at();
create trigger brands_set_updated_at             before update on public.brands             for each row execute function private.set_updated_at();

-- =========================================================
-- RLS: lectura para cualquier usuario autenticado (datos de referencia), escritura por permiso
-- =========================================================
alter table public.currencies         enable row level security;
alter table public.exchange_rates     enable row level security;
alter table public.units              enable row level security;
alter table public.vat_rates          enable row level security;
alter table public.product_categories enable row level security;
alter table public.brands             enable row level security;
alter table public.party_categories   enable row level security;

create policy currencies_select on public.currencies for select to authenticated using (true);
create policy currencies_insert on public.currencies for insert to authenticated with check ((select private.has_permission('settings.create')));
create policy currencies_update on public.currencies for update to authenticated
  using ((select private.has_permission('settings.update'))) with check ((select private.has_permission('settings.update')));

create policy exchange_rates_select on public.exchange_rates for select to authenticated using (true);
create policy exchange_rates_insert on public.exchange_rates for insert to authenticated with check ((select private.has_permission('finance.create')));

create policy units_select on public.units for select to authenticated using (true);
create policy units_insert on public.units for insert to authenticated with check ((select private.has_permission('settings.create')));
create policy units_update on public.units for update to authenticated
  using ((select private.has_permission('settings.update'))) with check ((select private.has_permission('settings.update')));

create policy vat_rates_select on public.vat_rates for select to authenticated using (true);
create policy vat_rates_insert on public.vat_rates for insert to authenticated with check ((select private.has_permission('settings.create')));
create policy vat_rates_update on public.vat_rates for update to authenticated
  using ((select private.has_permission('settings.update'))) with check ((select private.has_permission('settings.update')));

create policy party_categories_select on public.party_categories for select to authenticated using (true);
create policy party_categories_insert on public.party_categories for insert to authenticated with check ((select private.has_permission('settings.create')));
create policy party_categories_update on public.party_categories for update to authenticated
  using ((select private.has_permission('settings.update'))) with check ((select private.has_permission('settings.update')));

create policy product_categories_select on public.product_categories for select to authenticated using (true);
create policy product_categories_insert on public.product_categories for insert to authenticated with check ((select private.has_permission('products.create')));
create policy product_categories_update on public.product_categories for update to authenticated
  using ((select private.has_permission('products.update'))) with check ((select private.has_permission('products.update')));

create policy brands_select on public.brands for select to authenticated using (true);
create policy brands_insert on public.brands for insert to authenticated with check ((select private.has_permission('products.create')));
create policy brands_update on public.brands for update to authenticated
  using ((select private.has_permission('products.update'))) with check ((select private.has_permission('products.update')));

-- =========================================================
-- SEMILLA
-- =========================================================
insert into public.currencies (code, name, symbol) values
  ('ARS', 'Peso argentino', '$'),
  ('USD', 'Dolar estadounidense', 'US$');

insert into public.units (code, name, symbol, kind) values
  ('un',    'Unidad',          'un',  'count'),
  ('ml',    'Metro lineal',    'ml',  'length'),
  ('m2',    'Metro cuadrado',  'm2',  'area'),
  ('m3',    'Metro cubico',    'm3',  'volume'),
  ('kg',    'Kilogramo',       'kg',  'mass'),
  ('t',     'Tonelada',        't',   'mass'),
  ('l',     'Litro',           'l',   'volume'),
  ('paq',   'Paquete',         'paq', 'package'),
  ('caja',  'Caja',            'caja','package'),
  ('rollo', 'Rollo',           'rollo','package'),
  ('bolsa', 'Bolsa',           'bolsa','package'),
  ('barra', 'Barra',           'barra','piece'),
  ('tabla', 'Tabla',           'tabla','piece'),
  ('panel', 'Panel',           'panel','piece'),
  ('gl',    'Global (servicio)','gl', 'service');

insert into public.vat_rates (code, name, rate, kind, is_default) values
  ('iva_21',   'IVA 21%',   21.00, 'gravado',    true),
  ('iva_10_5', 'IVA 10,5%', 10.50, 'gravado',    false),
  ('iva_27',   'IVA 27%',   27.00, 'gravado',    false),
  ('iva_5',    'IVA 5%',     5.00, 'gravado',    false),
  ('iva_2_5',  'IVA 2,5%',   2.50, 'gravado',    false),
  ('exento',   'Exento',     0.00, 'exento',     false),
  ('no_gravado','No gravado',0.00, 'no_gravado', false);

-- Categorias: tomadas de la hoja de logistica de ALPA (propuesta editable)
insert into public.product_categories (code, name, sort_order) values
  ('deck',          'Deck',                 10),
  ('wall_panel',    'Wall Panel',           20),
  ('phr',           'PHR',                  30),
  ('perfileria',    'Perfileria',           40),
  ('canos_hierros', 'Canos y hierros',      50),
  ('zocalos',       'Zocalos',              60),
  ('revestimientos','Revestimientos',       70),
  ('siding',        'Siding',               80),
  ('varillas',      'Varillas',             90),
  ('pisos',         'Pisos',               100),
  ('herrajes',      'Herrajes',            110),
  ('insumos',       'Insumos',             120),
  ('corralon',      'Corralon',            130),
  ('servicios',     'Servicios',           140);
insert into public.product_categories (code, name, parent_id, sort_order)
select v.code, v.name, p.id, v.ord
from (values ('piso_spc','Piso SPC',101), ('piso_hdf','Piso HDF',102)) as v(code, name, ord)
join public.product_categories p on p.code = 'pisos';

-- Marcas con sigla confirmada por ALPA (las demas se cargan al importar productos)
insert into public.brands (name, code) values
  ('Mixawood',    'MW'),
  ('Kocmat',      'KM'),
  ('Sin Talar',   'STA'),
  ('Santa Luzia', 'SL');

-- Categorias de proveedor: las que usa Contagram en compras
insert into public.party_categories (code, name, applies_to) values
  ('productos_terminados', 'Productos terminados', 'supplier'),
  ('insumos',              'Insumos',              'supplier'),
  ('servicios_variables',  'Servicios variables',  'supplier');

-- =========================================================
-- AUDITORIA
-- =========================================================
select private.enable_audit('public.currencies');
select private.enable_audit('public.exchange_rates');
select private.enable_audit('public.units');
select private.enable_audit('public.vat_rates');
select private.enable_audit('public.product_categories');
select private.enable_audit('public.brands');
select private.enable_audit('public.party_categories');
