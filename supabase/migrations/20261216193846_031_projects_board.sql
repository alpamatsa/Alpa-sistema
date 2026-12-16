create table public.project_boards (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  sort_order int not null default 0
);
create table public.project_stages (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.project_boards(id),
  name text not null,
  sort_order int not null,
  is_done boolean not null default false,
  unique (board_id, name)
);
create table public.project_labels (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  color text not null default 'gray'
);
create table public.projects (
  id uuid primary key default gen_random_uuid(),
  board_id uuid not null references public.project_boards(id),
  stage_id uuid not null references public.project_stages(id),
  title text not null,
  customer_id uuid references public.parties(id),
  customer_name_text text,
  sale_id uuid references public.sales(id),
  quote_id uuid references public.quotes(id),
  phone text,
  address text,
  maps_url text,
  drive_url text,
  assignees text[] not null default '{}',
  due_at timestamptz,
  installer_team text,
  installer_cost numeric(14,2),
  details text,
  position numeric not null default 0,
  trello_id text unique,
  trello_url text,
  last_activity_at timestamptz,
  created_by uuid,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index projects_stage_idx on public.projects(stage_id, position) where deleted_at is null;
create index projects_customer_idx on public.projects(customer_id);
create table public.project_label_links (
  project_id uuid not null references public.projects(id),
  label_id uuid not null references public.project_labels(id),
  primary key (project_id, label_id)
);
create table public.project_stage_history (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id),
  from_stage_id uuid references public.project_stages(id),
  to_stage_id uuid not null references public.project_stages(id),
  moved_by uuid,
  moved_at timestamptz not null default now()
);
create index project_stage_history_project_idx on public.project_stage_history(project_id, moved_at);

alter table public.project_boards enable row level security;
alter table public.project_stages enable row level security;
alter table public.project_labels enable row level security;
alter table public.projects enable row level security;
alter table public.project_label_links enable row level security;
alter table public.project_stage_history enable row level security;

create policy project_boards_read on public.project_boards for select to authenticated using ((select private.has_permission('projects.read')));
create policy project_stages_read on public.project_stages for select to authenticated using ((select private.has_permission('projects.read')));
create policy project_labels_read on public.project_labels for select to authenticated using ((select private.has_permission('projects.read')));
create policy project_labels_write on public.project_labels for all to authenticated using ((select private.has_permission('projects.update'))) with check ((select private.has_permission('projects.update')));
create policy projects_read on public.projects for select to authenticated using ((select private.has_permission('projects.read')));
create policy projects_insert on public.projects for insert to authenticated with check ((select private.has_permission('projects.create')));
create policy projects_update on public.projects for update to authenticated using ((select private.has_permission('projects.update'))) with check ((select private.has_permission('projects.update')));
create policy project_label_links_read on public.project_label_links for select to authenticated using ((select private.has_permission('projects.read')));
create policy project_label_links_insert on public.project_label_links for insert to authenticated with check ((select private.has_permission('projects.update')) or (select private.has_permission('projects.create')));
create policy project_label_links_delete on public.project_label_links for delete to authenticated using ((select private.has_permission('projects.update')));
create policy project_stage_history_read on public.project_stage_history for select to authenticated using ((select private.has_permission('projects.read')));
create policy project_stage_history_insert on public.project_stage_history for insert to authenticated with check ((select private.has_permission('projects.update')));

create trigger projects_set_updated_at before update on public.projects for each row execute function private.set_updated_at();
select private.enable_audit('public.projects');
revoke all on public.project_boards, public.project_stages, public.project_labels, public.projects, public.project_label_links, public.project_stage_history from anon;

create function public.move_project(p_id uuid, p_stage uuid, p_position numeric)
returns void language plpgsql security invoker set search_path = '' as $$
declare v_old uuid; v_board uuid;
begin
  select stage_id, board_id into v_old, v_board from public.projects where id = p_id and deleted_at is null for update;
  if not found then raise exception 'La obra no existe o no tenes acceso.'; end if;
  if not exists (select 1 from public.project_stages where id = p_stage and board_id = v_board) then raise exception 'Esa etapa no pertenece a este tablero.'; end if;
  update public.projects set stage_id = p_stage, position = coalesce(p_position, 0) where id = p_id;
  if v_old <> p_stage then
    insert into public.project_stage_history(project_id, from_stage_id, to_stage_id, moved_by) values (p_id, v_old, p_stage, (select auth.uid()));
  end if;
end $$;
revoke all on function public.move_project(uuid, uuid, numeric) from public, anon;
grant execute on function public.move_project(uuid, uuid, numeric) to authenticated;

insert into public.project_boards(code, name, sort_order) values ('colocaciones', 'Colocaciones', 1), ('envios', 'Envíos', 2);
insert into public.project_stages(board_id, name, sort_order, is_done)
select b.id, s.name, s.ord, s.done from public.project_boards b join (values
  ('colocaciones','Coordinar visita',1,false),('colocaciones','Visita concretada',2,false),('colocaciones','Venta concretada',3,false),('colocaciones','Documentación',4,false),
  ('colocaciones','Producción taller',5,false),('colocaciones','Coordinar colocación',6,false),('colocaciones','Colocación coordinada',7,false),('colocaciones','Colocación en curso',8,false),
  ('colocaciones','Coordinar producción fotos',9,false),('colocaciones','Producción en curso',10,false),('colocaciones','Postventa / arreglo',11,false),('colocaciones','Finalizado',12,true),('colocaciones','Standby',13,false),
  ('envios','Venta concretada',1,false),('envios','Coordinar envío',2,false),('envios','Envío coordinado',3,false),('envios','Finalizado',4,true)
) as s(board, name, ord, done) on s.board = b.code;
insert into public.project_labels(name, color) values ('DECK','green'),('PHR 60-42','purple'),('PHR 42-21','purple'),('PHR 102-52','purple'),('PISO','yellow'),('ZOCALO','red'),('WALL PANEL','lime'),('SIDDING','sky'),('REVESTIMIENTO EPS','orange');
