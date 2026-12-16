create table public.warehouses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  notes text,
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
insert into public.warehouses(code, name, notes, sort_order) values
  ('escobar', 'Depósito Escobar', 'Depósito principal. Datos iniciales del conteo del depósito (pendiente de validación).', 1),
  ('gascon', 'Gascón 83', 'Sede de Boulogne. Pendiente de validación: qué mercadería se guarda ahí.', 2);

create table public.stock_movements (
  id uuid primary key default gen_random_uuid(),
  warehouse_id uuid not null references public.warehouses(id) on delete restrict,
  variant_id uuid not null references public.product_variants(id) on delete restrict,
  movement_date date not null default current_date,
  movement_type text not null check (movement_type in ('opening','in','out','adjustment')),
  quantity numeric(18,4) not null check (quantity <> 0),
  source_type text,
  source_id uuid,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  check ((movement_type = 'in' and quantity > 0) or (movement_type = 'out' and quantity < 0) or movement_type in ('opening','adjustment'))
);
create index stock_movements_variant_idx on public.stock_movements(variant_id, warehouse_id);
create index stock_movements_date_idx on public.stock_movements(movement_date desc, created_at desc);

alter table public.warehouses enable row level security;
alter table public.stock_movements enable row level security;
create policy warehouses_read on public.warehouses for select to authenticated using ((select private.has_permission('stock.read')));
create policy warehouses_write on public.warehouses for all to authenticated
  using ((select private.has_permission('stock.update'))) with check ((select private.has_permission('stock.update')));
create policy stock_movements_read on public.stock_movements for select to authenticated using ((select private.has_permission('stock.read')));
create policy stock_movements_insert on public.stock_movements for insert to authenticated
  with check ((select private.has_permission('stock.create')) or (select private.has_permission('stock.adjust')));

create trigger warehouses_set_updated_at before update on public.warehouses for each row execute function private.set_updated_at();
select private.enable_audit('public.warehouses');
select private.enable_audit('public.stock_movements');

create view public.v_stock_balance with (security_invoker = true) as
select m.variant_id, v.code as variant_code, v.name as variant_name, p.kind, u.code as unit_code,
       m.warehouse_id, w.name as warehouse_name, sum(m.quantity) as quantity, max(m.movement_date) as last_movement
from public.stock_movements m
join public.product_variants v on v.id = m.variant_id
join public.products p on p.id = v.product_id
join public.units u on u.id = p.stock_unit_id
join public.warehouses w on w.id = m.warehouse_id
group by m.variant_id, v.code, v.name, p.kind, u.code, m.warehouse_id, w.name;
revoke all on public.v_stock_balance from anon;