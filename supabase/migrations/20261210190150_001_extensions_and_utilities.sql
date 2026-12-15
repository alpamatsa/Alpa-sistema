-- Extensiones (en el esquema 'extensions', no en public)
create extension if not exists pgcrypto with schema extensions;
create extension if not exists pg_trgm  with schema extensions;  -- similitud de nombres (duplicados)
create extension if not exists unaccent with schema extensions;  -- normalizacion de texto

-- Esquema privado para funciones internas (no expuesto por la API de Supabase)
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated, service_role;

-- Las funciones nuevas en 'private' NO son ejecutables por defecto: se otorga explicitamente
alter default privileges in schema private revoke execute on functions from public;

-- Sistema interno: sin acceso anonimo a nada nuevo en public
alter default privileges in schema public revoke all on tables    from anon;
alter default privileges in schema public revoke all on functions from anon;
alter default privileges in schema public revoke all on sequences from anon;

-- Trigger generico para mantener updated_at
create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

comment on schema private is 'Funciones internas de ALPA ERP (permisos, auditoria). No expuesto por la API.';
