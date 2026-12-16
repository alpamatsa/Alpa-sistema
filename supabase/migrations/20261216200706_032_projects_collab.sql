alter table public.projects add column origin_project_id uuid references public.projects(id);

create table public.project_checklists (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id),
  title text not null,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create table public.project_checklist_items (
  id uuid primary key default gen_random_uuid(),
  checklist_id uuid not null references public.project_checklists(id),
  text text not null,
  done boolean not null default false,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create table public.project_comments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id),
  body text not null,
  created_by uuid,
  created_by_name text,
  created_at timestamptz not null default now()
);
create table public.project_links (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id),
  name text not null,
  url text not null,
  created_by uuid,
  created_at timestamptz not null default now()
);
create index project_checklists_project_idx on public.project_checklists(project_id);
create index project_checklist_items_list_idx on public.project_checklist_items(checklist_id);
create index project_comments_project_idx on public.project_comments(project_id, created_at);
create index project_links_project_idx on public.project_links(project_id);

alter table public.project_checklists enable row level security;
alter table public.project_checklist_items enable row level security;
alter table public.project_comments enable row level security;
alter table public.project_links enable row level security;
create policy project_checklists_read on public.project_checklists for select to authenticated using ((select private.has_permission('projects.read')));
create policy project_checklists_write on public.project_checklists for all to authenticated using ((select private.has_permission('projects.update'))) with check ((select private.has_permission('projects.update')));
create policy project_checklist_items_read on public.project_checklist_items for select to authenticated using ((select private.has_permission('projects.read')));
create policy project_checklist_items_write on public.project_checklist_items for all to authenticated using ((select private.has_permission('projects.update'))) with check ((select private.has_permission('projects.update')));
create policy project_comments_read on public.project_comments for select to authenticated using ((select private.has_permission('projects.read')));
create policy project_comments_insert on public.project_comments for insert to authenticated with check ((select private.has_permission('projects.read')) and created_by = (select auth.uid()));
create policy project_links_read on public.project_links for select to authenticated using ((select private.has_permission('projects.read')));
create policy project_links_write on public.project_links for all to authenticated using ((select private.has_permission('projects.update'))) with check ((select private.has_permission('projects.update')));
select private.enable_audit('public.project_comments');
revoke all on public.project_checklists, public.project_checklist_items, public.project_comments, public.project_links from anon;

create function public.copy_project_to_board(p_id uuid, p_board text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare s public.projects%rowtype; v_board uuid; v_stage uuid; v_new uuid;
begin
  select * into s from public.projects where id = p_id and deleted_at is null;
  if not found then raise exception 'La obra no existe o no tenes acceso.'; end if;
  select id into v_board from public.project_boards where code = p_board;
  if v_board is null then raise exception 'Tablero inexistente.'; end if;
  if v_board = s.board_id then raise exception 'La obra ya esta en ese tablero.'; end if;
  if exists (select 1 from public.projects x where x.origin_project_id = s.id and x.board_id = v_board and x.deleted_at is null) then
    raise exception 'Esta obra ya fue pasada a ese tablero.';
  end if;
  select id into v_stage from public.project_stages where board_id = v_board order by (name = 'Venta concretada') desc, sort_order limit 1;
  insert into public.projects(board_id, stage_id, title, customer_id, customer_name_text, sale_id, quote_id, phone, address, maps_url, drive_url, assignees, installer_team, details, position, origin_project_id, created_by)
  values (v_board, v_stage, s.title, s.customer_id, s.customer_name_text, s.sale_id, s.quote_id, s.phone, s.address, s.maps_url, s.drive_url, s.assignees, s.installer_team, s.details,
          extract(epoch from now()) * 1000, s.id, (select auth.uid()))
  returning id into v_new;
  insert into public.project_label_links(project_id, label_id) select v_new, label_id from public.project_label_links where project_id = s.id;
  return v_new;
end $$;
revoke all on function public.copy_project_to_board(uuid, text) from public, anon;
grant execute on function public.copy_project_to_board(uuid, text) to authenticated;

update public.project_boards set sort_order = 3 where code = 'envios';
update public.project_boards set sort_order = 2 where code = 'colocaciones';
insert into public.project_boards(code, name, sort_order) values ('visitas', 'Visitas', 1);
insert into public.project_stages(board_id, name, sort_order)
select b.id, m.name, m.ord from public.project_boards b, (values ('Febrero',1),('Marzo',2),('Abril',3),('Mayo',4),('Junio',5),('Julio',6),('Agosto',7),('Septiembre',8),('Octubre',9),('Noviembre',10),('Diciembre',11)) as m(name, ord)
where b.code = 'visitas';
