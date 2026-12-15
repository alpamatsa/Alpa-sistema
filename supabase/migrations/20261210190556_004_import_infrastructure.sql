-- =========================================================
-- LOTES DE IMPORTACION
-- =========================================================
create table public.import_batches (
  id            uuid primary key default gen_random_uuid(),
  module        text,                                   -- modulo destino (puede detectarse luego)
  source_system text not null default 'manual',         -- contagram, sheets, manual, ...
  status        text not null default 'uploaded'
                check (status in ('uploaded','analyzed','previewed','confirmed','importing','completed','failed','cancelled')),
  summary       jsonb not null default '{}'::jsonb,      -- conteos: validos, errores, duplicados, etc.
  notes         text,
  created_by    uuid references public.profiles(id) on delete set null,
  confirmed_by  uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  confirmed_at  timestamptz,
  completed_at  timestamptz,
  updated_at    timestamptz not null default now()
);
create index import_batches_status_idx     on public.import_batches(status, created_at desc);
create index import_batches_created_by_idx on public.import_batches(created_by);
create index import_batches_confirmed_by_idx on public.import_batches(confirmed_by);

-- =========================================================
-- ARCHIVOS DE ORIGEN (el original se conserva en Storage)
-- =========================================================
create table public.import_files (
  id               uuid primary key default gen_random_uuid(),
  batch_id         uuid not null references public.import_batches(id) on delete restrict,
  storage_bucket   text not null default 'imports',
  storage_path     text not null,
  original_name    text not null,
  mime_type        text,
  size_bytes       bigint check (size_bytes is null or size_bytes >= 0),
  sha256           text not null check (sha256 ~ '^[0-9a-f]{64}$'),  -- detecta el mismo archivo subido dos veces
  sheets           jsonb not null default '[]'::jsonb,               -- hojas y encabezados detectados
  detected_module  text,
  created_by       uuid references public.profiles(id) on delete set null,
  created_at       timestamptz not null default now()
);
create index import_files_batch_idx      on public.import_files(batch_id);
create index import_files_sha256_idx     on public.import_files(sha256);
create index import_files_created_by_idx on public.import_files(created_by);

-- =========================================================
-- FILAS IMPORTADAS (staging + trazabilidad fila por fila)
-- =========================================================
create table public.import_rows (
  id               bigint generated always as identity primary key,
  batch_id         uuid not null references public.import_batches(id) on delete restrict,
  file_id          uuid not null references public.import_files(id) on delete restrict,
  sheet_name       text not null default '',
  row_number       integer not null check (row_number > 0),
  row_hash         text not null,                         -- hash del contenido: idempotencia y duplicados
  raw_data         jsonb not null,                        -- tal cual venia en el archivo
  normalized_data  jsonb,                                 -- luego de mapeo y limpieza
  status           text not null default 'pending'
                   check (status in ('pending','valid','warning','error','duplicate','imported','skipped')),
  messages         jsonb not null default '[]'::jsonb,    -- errores y advertencias
  target_table     text,
  target_id        uuid,
  imported_at      timestamptz,
  created_at       timestamptz not null default now(),
  unique (file_id, sheet_name, row_number)
);
create index import_rows_batch_status_idx on public.import_rows(batch_id, status);
create index import_rows_row_hash_idx     on public.import_rows(row_hash);
create index import_rows_target_idx       on public.import_rows(target_table, target_id);

-- =========================================================
-- PLANTILLAS DE MAPEO (reutilizables entre importaciones)
-- =========================================================
create table public.import_mappings (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  module        text not null,
  source_system text not null default 'manual',
  mapping       jsonb not null,                           -- columna origen -> campo destino + transformaciones
  created_by    uuid references public.profiles(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  unique (module, name)
);
create index import_mappings_created_by_idx on public.import_mappings(created_by);

-- =========================================================
-- REFERENCIAS EXTERNAS (IDs de Contagram, planillas, etc.)
-- Una sola tabla para cualquier sistema de origen: no hay que
-- agregar columnas cada vez que aparece un Excel nuevo.
-- =========================================================
create table public.external_refs (
  id             uuid primary key default gen_random_uuid(),
  source_system  text not null,
  entity_type    text not null,            -- 'customer', 'supplier', 'product', ...
  external_id    text not null,
  entity_id      uuid not null,            -- id del registro en el ERP (polimorfico)
  import_row_id  bigint references public.import_rows(id) on delete set null,
  created_at     timestamptz not null default now(),
  unique (source_system, entity_type, external_id)
);
create index external_refs_entity_idx     on public.external_refs(entity_type, entity_id);
create index external_refs_import_row_idx on public.external_refs(import_row_id);
comment on table public.external_refs is
  'Vincula cada registro del ERP con su ID original y, via import_row_id, con el archivo y la fila de origen. La restriccion unica garantiza que reimportar no duplique.';

create trigger import_batches_set_updated_at  before update on public.import_batches
  for each row execute function private.set_updated_at();
create trigger import_mappings_set_updated_at before update on public.import_mappings
  for each row execute function private.set_updated_at();

-- =========================================================
-- RLS
-- =========================================================
alter table public.import_batches  enable row level security;
alter table public.import_files    enable row level security;
alter table public.import_rows     enable row level security;
alter table public.import_mappings enable row level security;
alter table public.external_refs   enable row level security;

-- import_batches
create policy import_batches_select on public.import_batches for select to authenticated
  using ((select private.has_permission('imports.read')));
create policy import_batches_insert on public.import_batches for insert to authenticated
  with check ((select private.has_permission('imports.create')));
create policy import_batches_update on public.import_batches for update to authenticated
  using ((select private.has_permission('imports.update')))
  with check ((select private.has_permission('imports.update')));
create policy import_batches_delete on public.import_batches for delete to authenticated
  using (
    (select private.has_permission('imports.delete'))
    and status in ('uploaded','analyzed','previewed','cancelled','failed')
  );

-- import_files (los originales no se borran)
create policy import_files_select on public.import_files for select to authenticated
  using ((select private.has_permission('imports.read')));
create policy import_files_insert on public.import_files for insert to authenticated
  with check ((select private.has_permission('imports.create')));
create policy import_files_update on public.import_files for update to authenticated
  using ((select private.has_permission('imports.update')))
  with check ((select private.has_permission('imports.update')));

-- import_rows
create policy import_rows_select on public.import_rows for select to authenticated
  using ((select private.has_permission('imports.read')));
create policy import_rows_insert on public.import_rows for insert to authenticated
  with check ((select private.has_permission('imports.create')));
create policy import_rows_update on public.import_rows for update to authenticated
  using ((select private.has_permission('imports.update')))
  with check ((select private.has_permission('imports.update')));

-- import_mappings
create policy import_mappings_select on public.import_mappings for select to authenticated
  using ((select private.has_permission('imports.read')));
create policy import_mappings_insert on public.import_mappings for insert to authenticated
  with check ((select private.has_permission('imports.create')));
create policy import_mappings_update on public.import_mappings for update to authenticated
  using ((select private.has_permission('imports.update')))
  with check ((select private.has_permission('imports.update')));
create policy import_mappings_delete on public.import_mappings for delete to authenticated
  using ((select private.has_permission('imports.delete')));

-- external_refs (se crean al ejecutar una importacion; no se editan ni borran)
create policy external_refs_select on public.external_refs for select to authenticated
  using ((select private.has_permission('imports.read')));
create policy external_refs_insert on public.external_refs for insert to authenticated
  with check ((select private.has_permission('imports.execute')));

-- =========================================================
-- STORAGE: bucket privado para archivos originales de importacion
-- =========================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('imports', 'imports', false, 52428800)   -- 50 MB
on conflict (id) do nothing;

create policy imports_storage_select on storage.objects for select to authenticated
  using (bucket_id = 'imports' and (select private.has_permission('imports.read')));
create policy imports_storage_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'imports' and (select private.has_permission('imports.create')));

-- =========================================================
-- AUDITORIA (las filas no se auditan: son masivas y ya son trazables por si mismas)
-- =========================================================
select private.enable_audit('public.import_batches');
select private.enable_audit('public.import_files');
select private.enable_audit('public.import_mappings');
select private.enable_audit('public.external_refs');
