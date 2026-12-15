-- =========================================================
-- PARTES: una sola entidad para clientes y proveedores
-- (una misma empresa puede ser cliente y proveedor sin duplicarse)
-- =========================================================
create table public.parties (
  id             uuid primary key default gen_random_uuid(),
  party_type     text check (party_type in ('person','company')),   -- nullable: no se asume cuando se desconoce
  name           text not null check (btrim(name) <> ''),
  legal_name     text,
  cuit           text check (cuit is null or cuit ~ '^[0-9]{11}$'),
  dni            text,
  vat_condition  text check (vat_condition in
                   ('responsable_inscripto','monotributo','exento','consumidor_final','no_alcanzado')),
  website        text,
  notes          text,
  is_active      boolean not null default true,
  deleted_at     timestamptz,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
comment on table public.parties is 'Clientes y proveedores. El rol se define por customer_profiles / supplier_profiles. CUIT unico cuando esta cargado.';

-- Un CUIT identifica a una sola parte (entre las no eliminadas)
create unique index parties_cuit_uidx on public.parties (cuit) where cuit is not null and deleted_at is null;
-- Busqueda por similitud de nombre (deteccion de duplicados al importar)
create index parties_name_trgm_idx on public.parties using gin (private.norm_text(name) extensions.gin_trgm_ops);

-- CUIT y DNI se guardan solo con digitos (la interfaz los formatea)
create or replace function private.normalize_party()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.cuit := nullif(regexp_replace(coalesce(new.cuit, ''), '\D', '', 'g'), '');
  new.dni  := nullif(regexp_replace(coalesce(new.dni,  ''), '\D', '', 'g'), '');
  new.name := btrim(new.name);
  return new;
end;
$$;
create trigger parties_normalize before insert or update on public.parties
  for each row execute function private.normalize_party();
create trigger parties_set_updated_at before update on public.parties
  for each row execute function private.set_updated_at();

-- Codigos legibles
create sequence public.customer_code_seq;
create sequence public.supplier_code_seq;

create table public.customer_profiles (
  party_id            uuid primary key references public.parties(id) on delete restrict,
  code                text not null unique default ('CLI-' || lpad(nextval('public.customer_code_seq')::text, 5, '0')),
  category_id         uuid references public.party_categories(id) on delete set null,
  payment_terms_days  integer check (payment_terms_days is null or payment_terms_days >= 0),
  notes               text,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index customer_profiles_category_idx on public.customer_profiles (category_id);

create table public.supplier_profiles (
  party_id            uuid primary key references public.parties(id) on delete restrict,
  code                text not null unique default ('PRV-' || lpad(nextval('public.supplier_code_seq')::text, 4, '0')),
  category_id         uuid references public.party_categories(id) on delete set null,
  payment_terms       text,
  lead_time_days      integer check (lead_time_days is null or lead_time_days >= 0),
  notes               text,
  is_active           boolean not null default true,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);
create index supplier_profiles_category_idx on public.supplier_profiles (category_id);

create table public.party_contacts (
  id          uuid primary key default gen_random_uuid(),
  party_id    uuid not null references public.parties(id) on delete restrict,
  name        text not null check (btrim(name) <> ''),
  position    text,
  email       text,
  phone       text,
  mobile      text,
  is_primary  boolean not null default false,
  notes       text,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index party_contacts_party_idx on public.party_contacts (party_id);
create unique index party_contacts_one_primary_idx on public.party_contacts (party_id) where is_primary and deleted_at is null;

create table public.party_addresses (
  id             uuid primary key default gen_random_uuid(),
  party_id       uuid not null references public.parties(id) on delete restrict,
  address_type   text not null default 'other'
                 check (address_type in ('fiscal','delivery','warehouse','office','other')),
  label          text,
  street         text,
  locality       text,
  province       text,
  postal_code    text,
  country        text not null default 'AR',
  maps_url       text,
  lat            numeric(9,6) check (lat is null or lat between -90 and 90),
  lng            numeric(9,6) check (lng is null or lng between -180 and 180),
  opening_hours  text,
  is_primary     boolean not null default false,
  is_active      boolean not null default true,
  notes          text,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index party_addresses_party_idx on public.party_addresses (party_id);
create unique index party_addresses_one_primary_idx on public.party_addresses (party_id, address_type) where is_primary and is_active;

create trigger customer_profiles_set_updated_at before update on public.customer_profiles for each row execute function private.set_updated_at();
create trigger supplier_profiles_set_updated_at before update on public.supplier_profiles for each row execute function private.set_updated_at();
create trigger party_contacts_set_updated_at    before update on public.party_contacts    for each row execute function private.set_updated_at();
create trigger party_addresses_set_updated_at   before update on public.party_addresses   for each row execute function private.set_updated_at();

-- =========================================================
-- ACCESO POR ROL DE LA PARTE
-- Ventas ve clientes pero no proveedores; Compras ve proveedores pero no clientes.
-- =========================================================
create or replace function private.party_access(p_party_id uuid, p_action text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select
    (private.has_permission('customers.' || p_action)
       and exists (select 1 from public.customer_profiles cp where cp.party_id = p_party_id))
    or
    (private.has_permission('suppliers.' || p_action)
       and exists (select 1 from public.supplier_profiles sp where sp.party_id = p_party_id))
    or
    -- partes todavia sin rol asignado: las ve quien tenga el permiso de cualquiera de los dos
    (not exists (select 1 from public.customer_profiles cp where cp.party_id = p_party_id)
       and not exists (select 1 from public.supplier_profiles sp where sp.party_id = p_party_id)
       and (private.has_permission('customers.' || p_action) or private.has_permission('suppliers.' || p_action)));
$$;
grant execute on function private.party_access(uuid, text) to authenticated, service_role;

-- =========================================================
-- RLS
-- =========================================================
alter table public.parties           enable row level security;
alter table public.customer_profiles enable row level security;
alter table public.supplier_profiles enable row level security;
alter table public.party_contacts    enable row level security;
alter table public.party_addresses   enable row level security;

create policy parties_select on public.parties for select to authenticated
  using (private.party_access(id, 'read'));
create policy parties_insert on public.parties for insert to authenticated
  with check ((select private.has_permission('customers.create')) or (select private.has_permission('suppliers.create')));
create policy parties_update on public.parties for update to authenticated
  using (private.party_access(id, 'update')) with check (private.party_access(id, 'update'));

create policy customer_profiles_select on public.customer_profiles for select to authenticated
  using ((select private.has_permission('customers.read')));
create policy customer_profiles_insert on public.customer_profiles for insert to authenticated
  with check ((select private.has_permission('customers.create')));
create policy customer_profiles_update on public.customer_profiles for update to authenticated
  using ((select private.has_permission('customers.update'))) with check ((select private.has_permission('customers.update')));

create policy supplier_profiles_select on public.supplier_profiles for select to authenticated
  using ((select private.has_permission('suppliers.read')));
create policy supplier_profiles_insert on public.supplier_profiles for insert to authenticated
  with check ((select private.has_permission('suppliers.create')));
create policy supplier_profiles_update on public.supplier_profiles for update to authenticated
  using ((select private.has_permission('suppliers.update'))) with check ((select private.has_permission('suppliers.update')));

create policy party_contacts_select on public.party_contacts for select to authenticated
  using (private.party_access(party_id, 'read'));
create policy party_contacts_insert on public.party_contacts for insert to authenticated
  with check (private.party_access(party_id, 'update'));
create policy party_contacts_update on public.party_contacts for update to authenticated
  using (private.party_access(party_id, 'update')) with check (private.party_access(party_id, 'update'));

create policy party_addresses_select on public.party_addresses for select to authenticated
  using (private.party_access(party_id, 'read'));
create policy party_addresses_insert on public.party_addresses for insert to authenticated
  with check (private.party_access(party_id, 'update'));
create policy party_addresses_update on public.party_addresses for update to authenticated
  using (private.party_access(party_id, 'update')) with check (private.party_access(party_id, 'update'));

-- =========================================================
-- DETECCION DE DUPLICADOS (security invoker: respeta RLS)
-- =========================================================
create or replace function public.similar_parties(p_name text, p_min real default 0.55)
returns table (id uuid, name text, similarity real)
language sql stable security invoker
set search_path = ''
as $$
  select p.id, p.name,
         extensions.similarity(private.norm_text(p.name), private.norm_text(p_name)) as similarity
  from public.parties p
  where p.deleted_at is null
    and private.norm_text(p.name) operator(extensions.%) private.norm_text(p_name)
    and extensions.similarity(private.norm_text(p.name), private.norm_text(p_name)) >= p_min
  order by similarity desc, p.name
  limit 20;
$$;
revoke execute on function public.similar_parties(text, real) from public, anon;
grant  execute on function public.similar_parties(text, real) to authenticated, service_role;

-- =========================================================
-- AUDITORIA
-- =========================================================
select private.enable_audit('public.parties');
select private.enable_audit('public.customer_profiles');
select private.enable_audit('public.supplier_profiles');
select private.enable_audit('public.party_contacts');
select private.enable_audit('public.party_addresses');
