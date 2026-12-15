-- =========================================================
-- API KEYS (solo se guarda el hash; la clave completa se muestra una unica vez al crearla)
-- =========================================================
create table public.api_keys (
  id                    uuid primary key default gen_random_uuid(),
  name                  text not null,
  key_prefix            text not null unique check (char_length(key_prefix) between 6 and 16),  -- visible, para identificarla
  key_hash              text not null unique,                                                   -- hash SHA-256, nunca la clave
  scopes                text[] not null default '{}',   -- codigos de permiso (modulo.accion)
  owner_user_id         uuid not null references public.profiles(id) on delete restrict,
  rate_limit_per_minute integer not null default 60 check (rate_limit_per_minute > 0),
  expires_at            timestamptz,
  last_used_at          timestamptz,
  revoked_at            timestamptz,
  revoked_by            uuid references public.profiles(id) on delete set null,
  created_by            uuid references public.profiles(id) on delete set null,
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);
comment on table public.api_keys is
  'Acceso permisado a la API v1. Permiso efectivo = scopes de la key INTERSECADOS con los permisos del usuario dueño. Las keys se revocan, no se borran.';
create index api_keys_owner_idx      on public.api_keys(owner_user_id);
create index api_keys_revoked_by_idx on public.api_keys(revoked_by);
create index api_keys_created_by_idx on public.api_keys(created_by);

create trigger api_keys_set_updated_at before update on public.api_keys
  for each row execute function private.set_updated_at();

-- =========================================================
-- REGISTRO DE USO DE LA API
-- =========================================================
create table public.api_key_usage_log (
  id           bigint generated always as identity primary key,
  api_key_id   uuid not null references public.api_keys(id) on delete restrict,
  occurred_at  timestamptz not null default now(),
  method       text not null,
  path         text not null,
  status_code  integer,
  duration_ms  integer,
  ip           inet,
  user_agent   text
);
create index api_key_usage_log_key_time_idx on public.api_key_usage_log(api_key_id, occurred_at desc);

-- =========================================================
-- ACCIONES PENDIENTES DE CONFIRMACION HUMANA
-- Toda operacion sensible pedida por IA/API se registra aca y no se ejecuta
-- hasta que una persona con permiso la apruebe.
-- =========================================================
create table public.pending_actions (
  id                   uuid primary key default gen_random_uuid(),
  action_type          text not null,                      -- ej: 'stock.adjust', 'payments.create'
  entity_type          text,
  entity_id            uuid,
  payload              jsonb not null default '{}'::jsonb,
  status               text not null default 'pending'
                       check (status in ('pending','approved','rejected','executed','failed','expired')),
  requested_by         uuid not null references public.profiles(id) on delete restrict,
  requested_via_key    uuid references public.api_keys(id) on delete set null,
  required_permission  text,                               -- permiso que debe tener quien aprueba
  reviewed_by          uuid references public.profiles(id) on delete set null,
  reviewed_at          timestamptz,
  review_note          text,
  executed_at          timestamptz,
  result               jsonb,
  error                text,
  expires_at           timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index pending_actions_status_idx       on public.pending_actions(status, created_at desc);
create index pending_actions_requested_by_idx on public.pending_actions(requested_by);
create index pending_actions_via_key_idx      on public.pending_actions(requested_via_key);
create index pending_actions_reviewed_by_idx  on public.pending_actions(reviewed_by);
create index pending_actions_entity_idx       on public.pending_actions(entity_type, entity_id);

create trigger pending_actions_set_updated_at before update on public.pending_actions
  for each row execute function private.set_updated_at();

-- Estados finales: no se pueden reabrir
create or replace function private.protect_final_actions()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.status in ('executed','rejected','expired') and new.status is distinct from old.status then
    raise exception 'La accion % ya esta en estado final (%) y no se puede modificar.', old.id, old.status;
  end if;
  return new;
end;
$$;
create trigger pending_actions_protect_final before update on public.pending_actions
  for each row execute function private.protect_final_actions();

-- =========================================================
-- RLS
-- =========================================================
alter table public.api_keys          enable row level security;
alter table public.api_key_usage_log enable row level security;
alter table public.pending_actions   enable row level security;

create policy api_keys_select on public.api_keys for select to authenticated
  using ((select private.has_permission('api_keys.read')));
create policy api_keys_insert on public.api_keys for insert to authenticated
  with check ((select private.has_permission('api_keys.create')));
create policy api_keys_update on public.api_keys for update to authenticated
  using ((select private.has_permission('api_keys.update')))
  with check ((select private.has_permission('api_keys.update')));
-- sin policy de delete: las keys se revocan

-- El hash nunca es legible desde el navegador: permiso por columna
revoke select on public.api_keys from authenticated;
grant select (id, name, key_prefix, scopes, owner_user_id, rate_limit_per_minute,
              expires_at, last_used_at, revoked_at, revoked_by, created_by, created_at, updated_at)
  on public.api_keys to authenticated;

-- El log de uso lo escribe solo el backend (service role); se lee con api_keys.read
create policy api_key_usage_log_select on public.api_key_usage_log for select to authenticated
  using ((select private.has_permission('api_keys.read')));
revoke insert, update, delete, truncate on public.api_key_usage_log from authenticated, anon;

-- pending_actions
create policy pending_actions_select on public.pending_actions for select to authenticated
  using (
    requested_by = (select auth.uid())
    or (select private.has_permission('actions.read'))
  );
create policy pending_actions_insert on public.pending_actions for insert to authenticated
  with check (requested_by = (select auth.uid()) and status = 'pending');
create policy pending_actions_update on public.pending_actions for update to authenticated
  using ((select private.has_permission('actions.review')))
  with check (
    (select private.has_permission('actions.review'))
    and reviewed_by = (select auth.uid())
  );

-- =========================================================
-- AUDITORIA (sin exponer el hash de las keys en el log)
-- =========================================================
select private.enable_audit('public.api_keys', array['key_hash']);
select private.enable_audit('public.pending_actions');
