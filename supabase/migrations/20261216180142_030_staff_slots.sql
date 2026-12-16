create table public.staff_slots (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  full_name text,
  email text,
  role_id uuid references public.roles(id),
  shared_email boolean not null default false,
  notes text,
  sort_order int not null default 0,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index staff_slots_email_uq on public.staff_slots (lower(email)) where email is not null and not shared_email and deleted_at is null;
alter table public.staff_slots enable row level security;
create policy staff_slots_select on public.staff_slots for select to authenticated using ((select private.has_permission('users.read')));
create policy staff_slots_insert on public.staff_slots for insert to authenticated with check ((select private.has_permission('users.update')));
create policy staff_slots_update on public.staff_slots for update to authenticated using ((select private.has_permission('users.update'))) with check ((select private.has_permission('users.update')));
create trigger staff_slots_set_updated_at before update on public.staff_slots for each row execute function private.set_updated_at();
select private.enable_audit('public.staff_slots');
revoke all on public.staff_slots from anon;
insert into public.staff_slots (label, sort_order) select 'Puesto ' || g, g from generate_series(2, 9) g;
