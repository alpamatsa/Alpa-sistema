-- Factura / PDF adjunto de cada compra (Storage privado + permisos iguales a los del comprobante)
alter table public.purchase_documents add column if not exists file_path text, add column if not exists file_name text;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('purchase-files', 'purchase-files', false, 4194304, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

-- ¿Puede esta persona cargar un archivo en este comprobante? (permiso + que el comprobante sea visible para ella)
create or replace function private.can_write_purchase_file(p_doc text) returns boolean
language sql stable security definer set search_path = '' as $$
  select (private.has_permission('purchases.create') or private.has_permission('purchases.update'))
    and exists (select 1 from public.purchase_documents d
                where d.id::text = p_doc and (d.is_fiscal or private.has_permission('purchases.read_internal')));
$$;
create or replace function private.can_read_purchase_file(p_doc text) returns boolean
language sql stable security definer set search_path = '' as $$
  select private.has_permission('purchases.read')
    and exists (select 1 from public.purchase_documents d
                where d.id::text = p_doc and (d.is_fiscal or private.has_permission('purchases.read_internal')));
$$;
revoke all on function private.can_write_purchase_file(text), private.can_read_purchase_file(text) from public, anon;
grant execute on function private.can_write_purchase_file(text), private.can_read_purchase_file(text) to authenticated;

create policy purchase_files_select on storage.objects for select to authenticated
  using (bucket_id = 'purchase-files' and (select private.can_read_purchase_file((storage.foldername(name))[1])));
create policy purchase_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'purchase-files' and (select private.can_write_purchase_file((storage.foldername(name))[1])));

-- Guarda en el comprobante cuál es su archivo (el archivo anterior no se borra de Storage).
create or replace function public.attach_purchase_file(p_doc uuid, p_path text, p_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.can_write_purchase_file(p_doc::text) then raise exception 'No tenés permiso para adjuntar archivos a este comprobante.'; end if;
  if p_path is null or split_part(p_path, '/', 1) <> p_doc::text then raise exception 'Ruta de archivo inválida.'; end if;
  update public.purchase_documents set file_path = p_path, file_name = left(p_name, 200) where id = p_doc;
end $$;
revoke all on function public.attach_purchase_file(uuid, text, text) from public, anon;
grant execute on function public.attach_purchase_file(uuid, text, text) to authenticated;
