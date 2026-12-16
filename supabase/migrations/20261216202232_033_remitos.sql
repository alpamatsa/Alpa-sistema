create sequence public.remito_number_seq start 1;

create table public.remitos (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.remito_number_seq'),
  sale_id uuid not null references public.sales(id) on delete restrict,
  issue_date date not null default current_date,
  delivery_address text,
  contact_text text,
  packages integer check (packages is null or packages >= 0),
  notes text,
  status text not null default 'issued' check (status in ('issued','cancelled')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index remitos_sale_idx on public.remitos(sale_id);
create index remitos_date_idx on public.remitos(issue_date desc);

create table public.remito_lines (
  id uuid primary key default gen_random_uuid(),
  remito_id uuid not null references public.remitos(id) on delete cascade,
  sale_line_id uuid not null references public.sale_lines(id) on delete restrict,
  line_no integer not null,
  code_text text,
  description text not null,
  quantity numeric(18,4) not null check (quantity > 0),
  observations text,
  unique (remito_id, line_no)
);
create index remito_lines_sale_line_idx on public.remito_lines(sale_line_id);

alter table public.remitos enable row level security;
alter table public.remito_lines enable row level security;

create policy remitos_read on public.remitos for select to authenticated
  using ((select private.has_permission('logistics.read')) or (select private.has_permission('sales.read')));
create policy remitos_insert on public.remitos for insert to authenticated
  with check ((select private.has_permission('logistics.create')) or (select private.has_permission('sales.update')));
create policy remitos_update on public.remitos for update to authenticated
  using ((select private.has_permission('logistics.update')) or (select private.has_permission('sales.update')))
  with check ((select private.has_permission('logistics.update')) or (select private.has_permission('sales.update')));
create policy remito_lines_read on public.remito_lines for select to authenticated
  using ((select private.has_permission('logistics.read')) or (select private.has_permission('sales.read')));
create policy remito_lines_insert on public.remito_lines for insert to authenticated
  with check ((select private.has_permission('logistics.create')) or (select private.has_permission('sales.update')));

create trigger remitos_set_updated_at before update on public.remitos for each row execute function private.set_updated_at();
select private.enable_audit('public.remitos');
select private.enable_audit('public.remito_lines');

create view public.v_sale_line_delivery with (security_invoker = true) as
select l.id as sale_line_id, l.sale_id, l.quantity as sold,
       coalesce(sum(rl.quantity) filter (where r.id is not null), 0) as delivered
from public.sale_lines l
left join public.remito_lines rl on rl.sale_line_id = l.id
left join public.remitos r on r.id = rl.remito_id and r.status = 'issued' and r.deleted_at is null
group by l.id;
revoke all on public.v_sale_line_delivery from anon;

create function public.create_remito(p_sale_id uuid, p_issue_date date, p_address text, p_contact text, p_packages integer, p_notes text, p_lines jsonb)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  s public.sales%rowtype; v_id uuid; v_number bigint; it jsonb; sl public.sale_lines%rowtype;
  v_qty numeric; v_done numeric; n int := 0;
begin
  select * into s from public.sales where id = p_sale_id and deleted_at is null for update;
  if not found then raise exception 'La venta no existe o no tenes acceso.'; end if;
  if s.status = 'cancelled' then raise exception 'La venta esta anulada.'; end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array' or jsonb_array_length(p_lines) = 0 then raise exception 'Elegi al menos un producto para el remito.'; end if;

  insert into public.remitos(sale_id, issue_date, delivery_address, contact_text, packages, notes)
  values (p_sale_id, coalesce(p_issue_date, current_date), nullif(trim(p_address), ''), nullif(trim(p_contact), ''), p_packages, nullif(trim(p_notes), ''))
  returning id, number into v_id, v_number;

  for it in select * from jsonb_array_elements(p_lines) loop
    v_qty := (it->>'quantity')::numeric;
    if v_qty is null or v_qty <= 0 then raise exception 'Las cantidades del remito deben ser mayores a cero.'; end if;
    select * into sl from public.sale_lines where id = (it->>'sale_line_id')::uuid and sale_id = p_sale_id;
    if not found then raise exception 'Un producto no pertenece a esta venta.'; end if;
    select coalesce(sum(rl.quantity), 0) into v_done from public.remito_lines rl join public.remitos r on r.id = rl.remito_id
      where rl.sale_line_id = sl.id and r.status = 'issued' and r.deleted_at is null and r.id <> v_id;
    if v_qty > sl.quantity - v_done then
      raise exception 'Renglon %: pediste % pero solo quedan % por entregar.', sl.line_no, v_qty, sl.quantity - v_done;
    end if;
    n := n + 1;
    insert into public.remito_lines(remito_id, sale_line_id, line_no, code_text, description, quantity, observations)
    values (v_id, sl.id, n, sl.code_text, sl.description, v_qty, nullif(trim(it->>'observations'), ''));
  end loop;
  return jsonb_build_object('id', v_id, 'number', v_number);
end $$;
revoke all on function public.create_remito(uuid, date, text, text, integer, text, jsonb) from public, anon;
grant execute on function public.create_remito(uuid, date, text, text, integer, text, jsonb) to authenticated;