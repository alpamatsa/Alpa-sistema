-- 049: seguros de accidentes personales (personal, pólizas, nómina, barrios) y andamios propios.
-- Los datos personales (DNI, CUIT, nacimiento) se ven solo con workers.read; las pólizas con insurance.read.
insert into public.permissions(code, module, action, description) values
  ('workers.read', 'workers', 'read', 'Ver personal (datos personales: DNI, CUIT, nacimiento)'),
  ('workers.create', 'workers', 'create', 'Cargar personal'),
  ('workers.update', 'workers', 'update', 'Editar personal'),
  ('insurance.read', 'insurance', 'read', 'Ver seguros y pólizas'),
  ('insurance.create', 'insurance', 'create', 'Cargar seguros y pólizas'),
  ('insurance.update', 'insurance', 'update', 'Editar seguros y pólizas'),
  ('scaffolds.read', 'scaffolds', 'read', 'Ver andamios'),
  ('scaffolds.update', 'scaffolds', 'update', 'Cargar y editar andamios')
on conflict (code) do nothing;

-- ===== Personal =====
create table public.worker_teams (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  kind text not null default 'otro' check (kind in ('colocadores', 'alpa', 'logistica', 'peones', 'otro')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.workers (
  id uuid primary key default gen_random_uuid(),
  first_name text not null check (btrim(first_name) <> ''),
  last_name text not null check (btrim(last_name) <> ''),
  dni text not null check (dni ~ '^\d{6,9}$'),
  cuit text check (cuit is null or cuit ~ '^\d{11}$'),
  birth_date date,
  team_id uuid references public.worker_teams(id),
  job_text text,                                     -- chofer, ayudante, etc.
  coverage text not null default 'ap' check (coverage in ('ap', 'art', 'a_confirmar')),
  is_active boolean not null default true,
  notes text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create unique index workers_dni_uniq on public.workers(dni) where deleted_at is null;
create index workers_team_idx on public.workers(team_id);

create table public.worker_documents (
  id uuid primary key default gen_random_uuid(),
  worker_id uuid not null references public.workers(id) on delete restrict,
  kind text not null check (kind in ('no_repeticion', 'libre_deuda', 'monotributo', 'antecedentes', 'capacitacion_hys', 'otro')),
  issued_on date, expires_on date, notes text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index worker_documents_worker_idx on public.worker_documents(worker_id);

-- ===== Seguros =====
create table public.insurers (
  id uuid primary key default gen_random_uuid(),
  code text not null unique, name text not null unique, notes text, is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
insert into public.insurers(code, name) values ('meridional', 'La Meridional'), ('patronal', 'Federación Patronal');

-- Barrios y titulares de obra: lo que cada uno pide (suma mínima, cláusula de no repetición a su favor, documentación)
create table public.insurance_places (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (btrim(name) <> ''),
  cuit text check (cuit is null or cuit ~ '^\d{11}$'),
  min_sum_insured numeric(18,2),
  requires_no_repeat boolean not null default false,
  requirements text,                                  -- documentación que piden (texto libre)
  is_active boolean not null default true,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

create table public.insurance_policies (
  id uuid primary key default gen_random_uuid(),
  insurer_id uuid not null references public.insurers(id),
  policy_number text,
  endorsement text,
  workflow text not null default 'emitida' check (workflow in ('solicitada', 'en_tramite', 'emitida', 'anulada')),
  project_id uuid references public.projects(id),
  site_name text not null check (btrim(site_name) <> ''),     -- obra
  location text,
  place_id uuid references public.insurance_places(id),
  architect_text text,                                -- arquitecto de ALPA a cargo
  valid_from date not null, valid_to date not null check (valid_to >= valid_from),
  activity text, coverage_scope text,
  sum_insured_per_person numeric(18,2) not null check (sum_insured_per_person >= 0),
  medical_sum numeric(18,2),
  legacy_team_text text,                              -- equipo tal como estaba en la planilla
  legacy_persons integer,                             -- cantidad de personas cuando no hay nómina cargada
  premium_net numeric(18,2), premium_total numeric(18,2), currency_code text not null default 'ARS',
  payment_due date, paid_on date,
  notes text,
  deleted_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index insurance_policies_dates_idx on public.insurance_policies(valid_to);

create table public.insurance_insured (
  id uuid primary key default gen_random_uuid(),
  policy_id uuid not null references public.insurance_policies(id) on delete restrict,
  worker_id uuid not null references public.workers(id) on delete restrict,
  added_on date, removed_on date,
  created_at timestamptz not null default now(),
  unique (policy_id, worker_id)
);
create table public.insurance_no_repeat (
  id uuid primary key default gen_random_uuid(),
  policy_id uuid not null references public.insurance_policies(id) on delete restrict,
  name text not null, cuit text check (cuit is null or cuit ~ '^\d{11}$'),
  created_at timestamptz not null default now()
);
create table public.insurance_files (
  id uuid primary key default gen_random_uuid(),
  policy_id uuid not null references public.insurance_policies(id) on delete restrict,
  kind text not null check (kind in ('poliza', 'factura', 'certificado', 'constancia', 'otro')),
  file_path text not null, file_name text not null,
  created_by uuid default auth.uid(), created_at timestamptz not null default now()
);

-- ===== Andamios propios =====
create table public.scaffold_inventory (
  id uuid primary key default gen_random_uuid(),
  item text not null unique, total_qty numeric(10,2) not null check (total_qty >= 0), notes text,
  updated_at timestamptz not null default now()
);
insert into public.scaffold_inventory(item, total_qty, notes) values ('Andamio (cuerpos)', 9.5, 'Propios. Total declarado por ALPA (pendiente de validación).');
create table public.scaffold_assignments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.projects(id),
  site_name text not null check (btrim(site_name) <> ''), location text,
  kind text not null default 'andamio' check (kind in ('andamio', 'volquete')),
  quantity numeric(10,2) not null check (quantity > 0),
  from_date date, to_date date, returned_on date,
  quote_text text, notes text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- ===== triggers, RLS, auditoría =====
do $$ declare t text; begin
  foreach t in array array['worker_teams','workers','worker_documents','insurers','insurance_places','insurance_policies','scaffold_inventory','scaffold_assignments'] loop
    execute format('create trigger %I before update on public.%I for each row execute function private.set_updated_at()', t || '_set_updated_at', t);
    execute format('alter table public.%I enable row level security', t);
  end loop;
end $$;
alter table public.insurance_insured enable row level security;
alter table public.insurance_no_repeat enable row level security;
alter table public.insurance_files enable row level security;

create policy worker_teams_read on public.worker_teams for select to authenticated using ((select private.has_permission('workers.read')));
create policy worker_teams_write on public.worker_teams for all to authenticated using ((select private.has_permission('workers.update'))) with check ((select private.has_permission('workers.update')));
create policy workers_read on public.workers for select to authenticated using ((select private.has_permission('workers.read')));
create policy workers_insert on public.workers for insert to authenticated with check ((select private.has_permission('workers.create')));
create policy workers_update on public.workers for update to authenticated using ((select private.has_permission('workers.update'))) with check ((select private.has_permission('workers.update')));
create policy worker_documents_read on public.worker_documents for select to authenticated using ((select private.has_permission('workers.read')));
create policy worker_documents_insert on public.worker_documents for insert to authenticated with check ((select private.has_permission('workers.update')));
create policy worker_documents_update on public.worker_documents for update to authenticated using ((select private.has_permission('workers.update'))) with check ((select private.has_permission('workers.update')));

create policy insurers_read on public.insurers for select to authenticated using ((select private.has_permission('insurance.read')));
create policy insurers_write on public.insurers for all to authenticated using ((select private.has_permission('insurance.update'))) with check ((select private.has_permission('insurance.update')));
create policy insurance_places_read on public.insurance_places for select to authenticated using ((select private.has_permission('insurance.read')));
create policy insurance_places_write on public.insurance_places for all to authenticated using ((select private.has_permission('insurance.update'))) with check ((select private.has_permission('insurance.update')));
create policy insurance_policies_read on public.insurance_policies for select to authenticated using ((select private.has_permission('insurance.read')));
create policy insurance_policies_insert on public.insurance_policies for insert to authenticated with check ((select private.has_permission('insurance.create')));
create policy insurance_policies_update on public.insurance_policies for update to authenticated using ((select private.has_permission('insurance.update'))) with check ((select private.has_permission('insurance.update')));
create policy insurance_insured_read on public.insurance_insured for select to authenticated using ((select private.has_permission('insurance.read')));
create policy insurance_insured_write on public.insurance_insured for all to authenticated using ((select private.has_permission('insurance.update'))) with check ((select private.has_permission('insurance.update')));
create policy insurance_no_repeat_read on public.insurance_no_repeat for select to authenticated using ((select private.has_permission('insurance.read')));
create policy insurance_no_repeat_write on public.insurance_no_repeat for all to authenticated using ((select private.has_permission('insurance.update'))) with check ((select private.has_permission('insurance.update')));
create policy insurance_files_read on public.insurance_files for select to authenticated using ((select private.has_permission('insurance.read')));
create policy insurance_files_insert on public.insurance_files for insert to authenticated with check ((select private.has_permission('insurance.update')));

create policy scaffold_inventory_read on public.scaffold_inventory for select to authenticated using ((select private.has_permission('scaffolds.read')));
create policy scaffold_inventory_write on public.scaffold_inventory for update to authenticated using ((select private.has_permission('scaffolds.update'))) with check ((select private.has_permission('scaffolds.update')));
create policy scaffold_assignments_read on public.scaffold_assignments for select to authenticated using ((select private.has_permission('scaffolds.read')));
create policy scaffold_assignments_insert on public.scaffold_assignments for insert to authenticated with check ((select private.has_permission('scaffolds.update')));
create policy scaffold_assignments_update on public.scaffold_assignments for update to authenticated using ((select private.has_permission('scaffolds.update'))) with check ((select private.has_permission('scaffolds.update')));

select private.enable_audit('public.workers');
select private.enable_audit('public.worker_teams');
select private.enable_audit('public.worker_documents');
select private.enable_audit('public.insurance_policies');
select private.enable_audit('public.insurance_insured');
select private.enable_audit('public.insurance_places');
select private.enable_audit('public.scaffold_assignments');
select private.enable_audit('public.scaffold_inventory');

-- ===== Archivos (Storage privado) =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('insurance-files', 'insurance-files', false, 8388608, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;
create policy insurance_files_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'insurance-files' and (select private.has_permission('insurance.read')));
create policy insurance_files_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'insurance-files' and (select private.has_permission('insurance.update')));

-- ===== Vistas =====
create view public.v_worker_list with (security_invoker = true) as
select w.id, w.first_name, w.last_name, w.last_name || ' ' || w.first_name as full_name, w.dni, w.cuit, w.birth_date,
  case when w.birth_date is null then null else extract(year from age((now() at time zone 'America/Argentina/Buenos_Aires')::date, w.birth_date))::int end as age,
  w.team_id, t.name as team_name, w.job_text, w.coverage, w.is_active, w.notes,
  array_remove(array[case when w.cuit is null then 'CUIT' end, case when w.birth_date is null then 'Fecha de nacimiento' end], null) as missing,
  (select count(*) from public.insurance_insured i join public.insurance_policies p on p.id = i.policy_id
     where i.worker_id = w.id and p.deleted_at is null and p.workflow <> 'anulada' and i.removed_on is null
       and p.valid_from <= (now() at time zone 'America/Argentina/Buenos_Aires')::date and p.valid_to >= (now() at time zone 'America/Argentina/Buenos_Aires')::date)::int as active_policies
from public.workers w left join public.worker_teams t on t.id = w.team_id
where w.deleted_at is null;

create view public.v_insurance_policy_list with (security_invoker = true) as
with d as (select (now() at time zone 'America/Argentina/Buenos_Aires')::date as today)
select p.id, p.policy_number, p.endorsement, p.workflow, i.name as insurer_name, p.insurer_id, p.project_id, p.site_name, p.location, p.place_id, pl.name as place_name,
  p.architect_text, p.valid_from, p.valid_to, p.activity, p.coverage_scope, p.sum_insured_per_person, p.medical_sum, p.legacy_team_text,
  greatest(coalesce(n.cnt, 0), coalesce(p.legacy_persons, 0)) as persons, coalesce(n.cnt, 0) as nominated,
  p.premium_net, p.premium_total, p.currency_code, p.payment_due, p.paid_on, p.notes,
  case when p.workflow = 'anulada' then 'anulada'
       when p.workflow in ('solicitada', 'en_tramite') then p.workflow
       when d.today < p.valid_from then 'programada'
       when d.today > p.valid_to then 'vencida'
       when p.valid_to - d.today <= 3 then 'por_vencer'
       else 'vigente' end as status,
  (p.valid_to - d.today) as days_left,
  case when p.premium_total is not null and greatest(coalesce(n.cnt, 0), coalesce(p.legacy_persons, 0)) > 0
       then round(p.premium_total / (greatest(coalesce(n.cnt, 0), coalesce(p.legacy_persons, 0)) * (p.valid_to - p.valid_from + 1)), 2) end as cost_per_person_day,
  p.created_at
from public.insurance_policies p
join public.insurers i on i.id = p.insurer_id
left join public.insurance_places pl on pl.id = p.place_id
left join (select policy_id, count(*)::int as cnt from public.insurance_insured where removed_on is null group by policy_id) n on n.policy_id = p.id
cross join d
where p.deleted_at is null;

create view public.v_scaffold_balance with (security_invoker = true) as
select inv.id, inv.item, inv.total_qty,
  coalesce((select sum(a.quantity) from public.scaffold_assignments a
    where a.kind = 'andamio' and a.deleted_at is null and a.returned_on is null
      and (a.from_date is null or a.from_date <= (now() at time zone 'America/Argentina/Buenos_Aires')::date)), 0)::numeric(10,2) as in_use
from public.scaffold_inventory inv;

grant select on public.v_worker_list, public.v_insurance_policy_list, public.v_scaffold_balance to authenticated;
