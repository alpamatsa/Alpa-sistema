-- 022: ventas (cabecera y lineas). Costos y resultado en tabla aparte con permiso propio.
insert into public.permissions(code, module, action, description)
values ('sales.read_costs', 'sales', 'read_costs', 'Ver costos y resultado (margen) de las ventas')
on conflict (code) do nothing;

create table public.sales (
  id            uuid primary key default gen_random_uuid(),
  number        bigint not null unique,          -- Id de Contagram
  sale_date     date not null,
  voucher_type  text not null default 'Venta',
  customer_id   uuid references public.customer_profiles(party_id) on delete restrict,
  customer_name_text text,
  currency_code text not null default 'ARS',
  net_total     numeric(18,2) not null default 0,
  total         numeric(18,2) not null default 0,
  status        text not null default 'confirmed' check (status in ('draft','confirmed','cancelled')),
  notes         text,
  source_system text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);
create index sales_date_idx on public.sales(sale_date desc);
create index sales_customer_idx on public.sales(customer_id);

create table public.sale_lines (
  id          uuid primary key default gen_random_uuid(),
  sale_id     uuid not null references public.sales(id) on delete cascade,
  line_no     int not null,
  variant_id  uuid references public.product_variants(id) on delete restrict,
  code_text   text,
  description text not null,
  quantity    numeric(18,4) not null,
  unit_price  numeric(18,4) not null,
  net_total   numeric(18,2) not null,
  total       numeric(18,2) not null,
  created_at  timestamptz not null default now(),
  unique (sale_id, line_no)
);
create index sale_lines_variant_idx on public.sale_lines(variant_id);

create table public.sale_line_costs (
  line_id    uuid primary key references public.sale_lines(id) on delete cascade,
  cost_total numeric(18,2) not null default 0,
  cmv_total  numeric(18,2) not null default 0,
  result     numeric(18,2) not null default 0
);

alter table public.sales enable row level security;
alter table public.sale_lines enable row level security;
alter table public.sale_line_costs enable row level security;
create policy sales_read   on public.sales for select to authenticated using ((select private.has_permission('sales.read')));
create policy sales_insert on public.sales for insert to authenticated with check ((select private.has_permission('sales.create')));
create policy sales_update on public.sales for update to authenticated using ((select private.has_permission('sales.update'))) with check ((select private.has_permission('sales.update')));
create policy sale_lines_read   on public.sale_lines for select to authenticated using ((select private.has_permission('sales.read')));
create policy sale_lines_insert on public.sale_lines for insert to authenticated with check ((select private.has_permission('sales.create')));
create policy sale_lines_update on public.sale_lines for update to authenticated using ((select private.has_permission('sales.update'))) with check ((select private.has_permission('sales.update')));
create policy sale_line_costs_read on public.sale_line_costs for select to authenticated using ((select private.has_permission('sales.read_costs')));
create policy sale_line_costs_insert on public.sale_line_costs for insert to authenticated with check ((select private.has_permission('sales.create')));

create trigger sales_set_updated_at before update on public.sales for each row execute function private.set_updated_at();
select private.enable_audit('public.sales');
select private.enable_audit('public.sale_lines');
select private.enable_audit('public.sale_line_costs');

create view public.v_sale_list with (security_invoker = true) as
select s.id, s.number, s.sale_date, s.voucher_type, s.status, s.customer_id, cp.code as customer_code,
       coalesce(pa.name, s.customer_name_text) as customer_name, s.currency_code, s.net_total, s.total,
       (select count(*) from public.sale_lines l where l.sale_id = s.id) as line_count
from public.sales s
left join public.customer_profiles cp on cp.party_id = s.customer_id
left join public.parties pa on pa.id = s.customer_id
where s.deleted_at is null;
revoke all on public.v_sale_list from anon;
grant select on public.v_sale_list to authenticated;
