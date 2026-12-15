-- =========================================================
-- REGISTRO DE AUDITORIA (solo se agrega, nunca se modifica ni se borra)
-- =========================================================
create table public.audit_log (
  id              bigint generated always as identity primary key,
  occurred_at     timestamptz not null default now(),
  user_id         uuid,            -- sin FK a proposito: el log sobrevive a cualquier cambio de usuarios
  actor_role      text,            -- rol de base de datos (authenticated, service_role, etc.)
  table_name      text not null,
  record_id       text,
  action          text not null check (action in ('INSERT','UPDATE','DELETE')),
  old_data        jsonb,
  new_data        jsonb,
  changed_fields  text[]
);
comment on table public.audit_log is 'Auditoria inmutable: quien, cuando, que tabla y valores antes/despues.';

create index audit_log_table_record_idx on public.audit_log (table_name, record_id);
create index audit_log_user_time_idx    on public.audit_log (user_id, occurred_at desc);
create index audit_log_time_idx         on public.audit_log (occurred_at desc);

-- Inmutabilidad
create or replace function private.block_mutation()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'La tabla % es de solo lectura (no admite % ).', tg_table_name, tg_op;
end;
$$;
create trigger audit_log_immutable before update or delete on public.audit_log
  for each row execute function private.block_mutation();
create trigger audit_log_no_truncate before truncate on public.audit_log
  for each statement execute function private.block_mutation();

alter table public.audit_log enable row level security;
create policy audit_log_select on public.audit_log for select to authenticated
  using ((select private.has_permission('audit.read')));
revoke insert, update, delete, truncate on public.audit_log from authenticated, anon;

-- =========================================================
-- TRIGGER GENERICO DE AUDITORIA
-- Argumentos del trigger = columnas a excluir del registro (ej: hashes)
-- =========================================================
create or replace function private.audit_row_change()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
declare
  v_old      jsonb;
  v_new      jsonb;
  v_changed  text[];
  v_id       text;
begin
  if tg_op in ('UPDATE','DELETE') then
    v_old := to_jsonb(old) - tg_argv;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    v_new := to_jsonb(new) - tg_argv;
  end if;

  if tg_op = 'UPDATE' then
    select array_agg(n.key order by n.key)
      into v_changed
    from jsonb_each(v_new) n
    where n.key <> 'updated_at'
      and n.value is distinct from (v_old -> n.key);
    -- Sin cambios reales: no se registra
    if v_changed is null then
      return new;
    end if;
  end if;

  v_id := coalesce(v_new ->> 'id', v_old ->> 'id');

  insert into public.audit_log
    (user_id, actor_role, table_name, record_id, action, old_data, new_data, changed_fields)
  values
    ((select auth.uid()), (select auth.role()), tg_table_name, v_id, tg_op, v_old, v_new, v_changed);

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

-- Helper para activar auditoria en una tabla
create or replace function private.enable_audit(p_table regclass, p_exclude text[] default '{}')
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_name text := 'audit_' || replace(p_table::text, 'public.', '');
  v_args text := coalesce((select string_agg(quote_literal(x), ',') from unnest(p_exclude) x), '');
begin
  execute format('drop trigger if exists %I on %s', v_name, p_table);
  execute format(
    'create trigger %I after insert or update or delete on %s for each row execute function private.audit_row_change(%s)',
    v_name, p_table, v_args
  );
end;
$$;

-- Tablas de seguridad existentes
select private.enable_audit('public.profiles');
select private.enable_audit('public.roles');
select private.enable_audit('public.role_permissions');
select private.enable_audit('public.user_roles');
