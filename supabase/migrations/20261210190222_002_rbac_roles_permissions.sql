-- =========================================================
-- PERFILES (1:1 con auth.users)
-- =========================================================
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete restrict,
  email       text,
  full_name   text,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
comment on table public.profiles is 'Perfil de cada usuario del ERP. Se desactiva (is_active=false), no se borra.';

-- =========================================================
-- ROLES Y PERMISOS
-- =========================================================
create table public.roles (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique check (code ~ '^[a-z][a-z0-9_]*$'),
  name         text not null,
  description  text,
  is_superuser boolean not null default false,  -- acceso total, incluso a permisos futuros
  is_system    boolean not null default false,  -- rol semilla: no se borra ni cambia su codigo
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.permissions (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique,            -- formato modulo.accion
  module       text not null,
  action       text not null,
  description  text,
  created_at   timestamptz not null default now(),
  unique (module, action)
);

create table public.role_permissions (
  id             uuid primary key default gen_random_uuid(),
  role_id        uuid not null references public.roles(id) on delete cascade,
  permission_id  uuid not null references public.permissions(id) on delete cascade,
  created_at     timestamptz not null default now(),
  unique (role_id, permission_id)
);
create index role_permissions_permission_id_idx on public.role_permissions(permission_id);

create table public.user_roles (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles(id) on delete cascade,
  role_id     uuid not null references public.roles(id) on delete cascade,
  created_by  uuid references public.profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  unique (user_id, role_id)
);
create index user_roles_role_id_idx    on public.user_roles(role_id);
create index user_roles_created_by_idx on public.user_roles(created_by);

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger roles_set_updated_at before update on public.roles
  for each row execute function private.set_updated_at();

-- =========================================================
-- FUNCIONES DE PERMISOS (SECURITY DEFINER, esquema private)
-- =========================================================
create or replace function private.is_superuser()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id and p.is_active
    join public.roles r    on r.id = ur.role_id and r.is_active and r.is_superuser
    where ur.user_id = (select auth.uid())
  );
$$;

create or replace function private.has_permission(p_code text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id and p.is_active
    join public.roles r    on r.id = ur.role_id and r.is_active
    where ur.user_id = (select auth.uid())
      and (
        r.is_superuser
        or exists (
          select 1
          from public.role_permissions rp
          join public.permissions pe on pe.id = rp.permission_id
          where rp.role_id = r.id and pe.code = p_code
        )
      )
  );
$$;

create or replace function private.role_is_superuser(p_role_id uuid)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select coalesce((select r.is_superuser from public.roles r where r.id = p_role_id), false);
$$;

grant execute on function private.is_superuser()            to authenticated, service_role;
grant execute on function private.has_permission(text)      to authenticated, service_role;
grant execute on function private.role_is_superuser(uuid)   to authenticated, service_role;

-- Permisos efectivos del usuario actual (SECURITY INVOKER: respeta RLS)
create or replace function public.my_permissions()
returns setof text
language sql stable security invoker
set search_path = ''
as $$
  select pe.code
  from public.permissions pe
  where (select private.is_superuser())
  union
  select pe.code
  from public.user_roles ur
  join public.profiles p on p.id = ur.user_id and p.is_active
  join public.roles r on r.id = ur.role_id and r.is_active
  join public.role_permissions rp on rp.role_id = r.id
  join public.permissions pe on pe.id = rp.permission_id
  where ur.user_id = (select auth.uid());
$$;
revoke execute on function public.my_permissions() from public, anon;
grant  execute on function public.my_permissions() to authenticated, service_role;

-- =========================================================
-- PROTECCION DE ROLES DEL SISTEMA
-- =========================================================
create or replace function private.protect_system_roles()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.is_system then
    if tg_op = 'DELETE' then
      raise exception 'Los roles del sistema no se pueden eliminar (%).', old.code;
    end if;
    if new.code <> old.code or new.is_system <> old.is_system or new.is_superuser <> old.is_superuser then
      raise exception 'No se puede cambiar codigo, is_system ni is_superuser de un rol del sistema (%).', old.code;
    end if;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;
create trigger roles_protect_system before update or delete on public.roles
  for each row execute function private.protect_system_roles();

-- =========================================================
-- NUEVO USUARIO DE AUTH -> PERFIL
-- =========================================================
create or replace function private.handle_new_user()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, nullif(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create or replace function private.handle_user_email_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  update public.profiles set email = new.email where id = new.id;
  return new;
end;
$$;
create trigger on_auth_user_email_changed after update of email on auth.users
  for each row when (old.email is distinct from new.email)
  execute function private.handle_user_email_change();

-- =========================================================
-- RLS
-- =========================================================
alter table public.profiles         enable row level security;
alter table public.roles            enable row level security;
alter table public.permissions      enable row level security;
alter table public.role_permissions enable row level security;
alter table public.user_roles       enable row level security;

-- profiles
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select private.has_permission('users.read')));
create policy profiles_update on public.profiles for update to authenticated
  using ((select private.has_permission('users.update')))
  with check ((select private.has_permission('users.update')));

-- permissions: catalogo legible por cualquier usuario autenticado; se modifica solo por migraciones
create policy permissions_select on public.permissions for select to authenticated
  using (true);

-- roles
create policy roles_select on public.roles for select to authenticated
  using (
    id in (select ur.role_id from public.user_roles ur where ur.user_id = (select auth.uid()))
    or (select private.has_permission('roles.read'))
  );
create policy roles_insert on public.roles for insert to authenticated
  with check (
    (select private.has_permission('roles.create'))
    and (not is_superuser or (select private.is_superuser()))
  );
create policy roles_update on public.roles for update to authenticated
  using (
    (select private.has_permission('roles.update'))
    and (not is_superuser or (select private.is_superuser()))
  )
  with check (
    (select private.has_permission('roles.update'))
    and (not is_superuser or (select private.is_superuser()))
  );
create policy roles_delete on public.roles for delete to authenticated
  using ((select private.has_permission('roles.delete')) and not is_system);

-- role_permissions
create policy role_permissions_select on public.role_permissions for select to authenticated
  using (
    role_id in (select ur.role_id from public.user_roles ur where ur.user_id = (select auth.uid()))
    or (select private.has_permission('roles.read'))
  );
create policy role_permissions_insert on public.role_permissions for insert to authenticated
  with check (
    (select private.has_permission('roles.update'))
    and (not private.role_is_superuser(role_id) or (select private.is_superuser()))
  );
create policy role_permissions_update on public.role_permissions for update to authenticated
  using (
    (select private.has_permission('roles.update'))
    and (not private.role_is_superuser(role_id) or (select private.is_superuser()))
  )
  with check (
    (select private.has_permission('roles.update'))
    and (not private.role_is_superuser(role_id) or (select private.is_superuser()))
  );
create policy role_permissions_delete on public.role_permissions for delete to authenticated
  using (
    (select private.has_permission('roles.update'))
    and (not private.role_is_superuser(role_id) or (select private.is_superuser()))
  );

-- user_roles: nadie sin ser superusuario puede asignar un rol superusuario
create policy user_roles_select on public.user_roles for select to authenticated
  using (user_id = (select auth.uid()) or (select private.has_permission('users.read')));
create policy user_roles_insert on public.user_roles for insert to authenticated
  with check (
    (select private.has_permission('users.update'))
    and (not private.role_is_superuser(role_id) or (select private.is_superuser()))
  );
create policy user_roles_update on public.user_roles for update to authenticated
  using (
    (select private.has_permission('users.update'))
    and (not private.role_is_superuser(role_id) or (select private.is_superuser()))
  )
  with check (
    (select private.has_permission('users.update'))
    and (not private.role_is_superuser(role_id) or (select private.is_superuser()))
  );
create policy user_roles_delete on public.user_roles for delete to authenticated
  using (
    (select private.has_permission('users.update'))
    and (not private.role_is_superuser(role_id) or (select private.is_superuser()))
  );

-- =========================================================
-- SEMILLA: CATALOGO DE PERMISOS
-- =========================================================
insert into public.permissions (code, module, action, description)
select m || '.' || a, m, a, m || ': ' || a
from unnest(array[
  'customers','suppliers','products','price_lists','projects','quotes','sales',
  'purchases','receipts','stock','logistics','invoices','payments','finance',
  'imports','safety','settings','users','roles','api_keys'
]) as m
cross join unnest(array['read','create','update','delete']) as a;

insert into public.permissions (code, module, action, description) values
  ('dashboard.read',    'dashboard', 'read',    'Ver el dashboard'),
  ('reports.read',      'reports',   'read',    'Ver reportes'),
  ('reports.export',    'reports',   'export',  'Exportar reportes'),
  ('audit.read',        'audit',     'read',    'Consultar el registro de auditoria'),
  ('stock.adjust',      'stock',     'adjust',  'Ajustar stock (operacion sensible)'),
  ('stock.transfer',    'stock',     'transfer','Transferir stock entre depositos'),
  ('purchases.confirm', 'purchases', 'confirm', 'Confirmar ordenes de compra (operacion sensible)'),
  ('payments.approve',  'payments',  'approve', 'Aprobar pagos (operacion sensible)'),
  ('imports.execute',   'imports',   'execute', 'Ejecutar una importacion confirmada'),
  ('actions.read',      'actions',   'read',    'Ver acciones pendientes de confirmacion'),
  ('actions.review',    'actions',   'review',  'Aprobar o rechazar acciones pendientes');

-- =========================================================
-- SEMILLA: ROLES (los 6 perfiles definidos por ALPA)
-- =========================================================
insert into public.roles (code, name, description, is_superuser, is_system) values
  ('general_admin',  'Administracion general', 'Perfil de Jero: vision global y acceso total.', true,  true),
  ('administracion', 'Administracion',         'Facturas, pagos, cobros y finanzas.',           false, true),
  ('deposito',       'Deposito',               'Stock, recepciones y movimientos.',             false, true),
  ('ventas',         'Ventas',                 'Clientes, presupuestos y ventas.',              false, true),
  ('compras',        'Compras',                'Proveedores, cotizaciones y ordenes.',          false, true),
  ('logistica',      'Logistica',              'Entregas, fleteros y recorridos.',              false, true);

-- Asignacion inicial de permisos (editable; pendiente de validacion con ALPA)
create or replace function pg_temp.grant_perms(p_role text, p_codes text[])
returns void language sql as $$
  insert into public.role_permissions (role_id, permission_id)
  select r.id, pe.id
  from public.roles r, public.permissions pe
  where r.code = p_role and pe.code = any(p_codes)
  on conflict do nothing;
$$;

-- Administracion
select pg_temp.grant_perms('administracion', array[
  'invoices.read','invoices.create','invoices.update','invoices.delete',
  'payments.read','payments.create','payments.update','payments.delete','payments.approve',
  'finance.read','finance.create','finance.update','finance.delete',
  'customers.read','suppliers.read','products.read','price_lists.read','projects.read',
  'quotes.read','sales.read','purchases.read','receipts.read','stock.read',
  'dashboard.read','reports.read','reports.export'
]);

-- Deposito (stock.adjust queda reservado a superusuario hasta validar el flujo de confirmacion)
select pg_temp.grant_perms('deposito', array[
  'stock.read','stock.create','stock.update','stock.transfer',
  'receipts.read','receipts.create','receipts.update',
  'products.read','suppliers.read','purchases.read','projects.read','logistics.read',
  'dashboard.read'
]);

-- Ventas
select pg_temp.grant_perms('ventas', array[
  'customers.read','customers.create','customers.update','customers.delete',
  'quotes.read','quotes.create','quotes.update','quotes.delete',
  'sales.read','sales.create','sales.update','sales.delete',
  'projects.read','projects.create','projects.update',
  'products.read','price_lists.read','stock.read','logistics.read',
  'dashboard.read','reports.read'
]);

-- Compras (purchases.confirm queda reservado a superusuario hasta validar el flujo de confirmacion)
select pg_temp.grant_perms('compras', array[
  'suppliers.read','suppliers.create','suppliers.update','suppliers.delete',
  'purchases.read','purchases.create','purchases.update','purchases.delete',
  'price_lists.read','price_lists.create','price_lists.update','price_lists.delete',
  'products.read','products.create','products.update',
  'receipts.read','projects.read','stock.read','quotes.read',
  'dashboard.read'
]);

-- Logistica
select pg_temp.grant_perms('logistica', array[
  'logistics.read','logistics.create','logistics.update','logistics.delete',
  'receipts.read','stock.read','projects.read','customers.read','sales.read','purchases.read',
  'dashboard.read'
]);
