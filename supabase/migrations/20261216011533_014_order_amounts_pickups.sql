-- 014: importes y referencia externa en pedidos de compra + retiros de mercaderia.
alter table public.purchase_orders
  add column external_ref   text,                       -- Nº de factura/pedido del proveedor (ej. Kocmat "4061/2777")
  add column amount_total   numeric(18,2),              -- monto del pedido en la moneda del pedido
  add column amount_confirmed boolean not null default false;

create table public.purchase_pickups (
  id            uuid primary key default gen_random_uuid(),
  order_id      uuid references public.purchase_orders(id) on delete restrict,
  order_ref_text text,                                   -- como figuraba en la planilla
  pickup_date   date,
  boxes         numeric(18,2),
  color_text    text,
  picked_by_text text,
  shift_text    text,
  status_text   text,
  notes         text,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index purchase_pickups_order_idx on public.purchase_pickups(order_id);
alter table public.purchase_pickups enable row level security;
create policy pickups_read   on public.purchase_pickups for select to authenticated using ((select private.has_permission('purchases.read')));
create policy pickups_insert on public.purchase_pickups for insert to authenticated with check ((select private.has_permission('purchases.create')));
create policy pickups_update on public.purchase_pickups for update to authenticated using ((select private.has_permission('purchases.update'))) with check ((select private.has_permission('purchases.update')));
create trigger purchase_pickups_set_updated_at before update on public.purchase_pickups for each row execute function private.set_updated_at();
select private.enable_audit('public.purchase_pickups');
