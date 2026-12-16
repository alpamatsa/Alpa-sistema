create table public.logistics_addresses (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  kind text not null check (kind in ('OFICINA','DEPOSITO','PROVEEDOR','CLIENTE','OTRO')),
  name text not null,
  address text,
  locality text,
  lat numeric(10,7),
  lng numeric(10,7),
  maps_url text,
  hours_text text,
  hours_1 text,
  hours_2 text,
  use_as_origin boolean not null default false,
  geo_status text not null default 'PENDIENTE' check (geo_status in ('OK','PENDIENTE','REVISAR')),
  notes text,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.carriers (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  name text not null,
  is_active boolean not null default true,
  capacity_kg numeric(12,2),
  tolerance_kg numeric(12,2),
  box_length_m numeric(8,2),
  box_width_m numeric(8,2),
  box_height_m numeric(8,2),
  included_helpers integer not null default 0,
  quoted_helpers integer not null default 0,
  billing_mode text not null check (billing_mode in ('HORA','VIAJE_FIJO')),
  tolls text,
  phone text,
  notes text,
  data_status text not null default 'VALIDAR' check (data_status in ('OK','VALIDAR','INCOMPLETO')),
  pending_data text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.carrier_rates (
  id uuid primary key default gen_random_uuid(),
  legacy_id text unique,
  carrier_id uuid references public.carriers(id) on delete restrict,
  concept text not null check (concept in ('MINIMO_VIAJE','HORA_CAMION','HORAS_MINIMAS','AYUDANTE','ESCALERAS','PEON_DIA')),
  amount numeric(14,2),
  unit text,
  condition_text text,
  valid_from date,
  use_in_calc boolean not null default false,
  confirmed boolean not null default false,
  source text,
  currency text not null default 'ARS',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index carrier_rates_carrier_idx on public.carrier_rates(carrier_id);

create table public.logistics_config (
  key text primary key,
  value text,
  description text,
  updated_at timestamptz not null default now()
);

create table public.logistics_materials (
  id text primary key,
  category text,
  name text not null,
  contagram_alias text,
  presentation text,
  contagram_unit text,
  piece text,
  length_m numeric(10,3),
  width_m numeric(10,3),
  pieces_per_m2 numeric(12,4),
  pieces_per_box numeric(12,4),
  m2_per_box numeric(12,4),
  weight_kg numeric(12,3),
  weight_basis text,
  original_data text,
  notes text,
  status text,
  is_active boolean not null default true,
  freight_unit text,
  contagram_codes text,
  kind text,
  thickness_m numeric(10,4),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.logistics_material_codes (
  contagram_code text primary key,
  material_id text,
  color text,
  supplier text,
  sigla text,
  contagram_name text,
  is_active boolean not null default true
);
create index logistics_material_codes_material_idx on public.logistics_material_codes(material_id);
comment on column public.logistics_material_codes.material_id is 'Puede traer más de un id separados por " | " (p. ej. barra de 3 m y de 6 m).';

alter table public.logistics_addresses enable row level security;
alter table public.carriers enable row level security;
alter table public.carrier_rates enable row level security;
alter table public.logistics_config enable row level security;
alter table public.logistics_materials enable row level security;
alter table public.logistics_material_codes enable row level security;

do $$
declare t text;
begin
  foreach t in array array['logistics_addresses','carriers','carrier_rates','logistics_config','logistics_materials','logistics_material_codes'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select private.has_permission(''logistics.read'')))', t||'_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.has_permission(''logistics.create'')))', t||'_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.has_permission(''logistics.update''))) with check ((select private.has_permission(''logistics.update'')))', t||'_update', t);
  end loop;
end $$;

create trigger logistics_addresses_set_updated_at before update on public.logistics_addresses for each row execute function private.set_updated_at();
create trigger carriers_set_updated_at before update on public.carriers for each row execute function private.set_updated_at();
create trigger carrier_rates_set_updated_at before update on public.carrier_rates for each row execute function private.set_updated_at();
create trigger logistics_config_set_updated_at before update on public.logistics_config for each row execute function private.set_updated_at();
create trigger logistics_materials_set_updated_at before update on public.logistics_materials for each row execute function private.set_updated_at();
select private.enable_audit('public.logistics_addresses');
select private.enable_audit('public.carriers');
select private.enable_audit('public.carrier_rates');
select private.enable_audit('public.logistics_config');
select private.enable_audit('public.logistics_materials');

create view public.v_logistics_variant_data with (security_invoker = true) as
select v.id as variant_id, v.code as variant_code, v.name as variant_name,
       c.material_id, m.name as material_name, m.freight_unit, m.weight_kg, m.weight_basis, m.length_m, m.piece, m.status as material_status, c.color
from public.logistics_material_codes c
join public.product_variants v on v.code = c.contagram_code
left join public.logistics_materials m on m.id = c.material_id;
revoke all on public.v_logistics_variant_data from anon;
