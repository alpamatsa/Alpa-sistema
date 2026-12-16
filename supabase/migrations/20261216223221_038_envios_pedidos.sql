create sequence public.shipment_plan_seq start 1;
create sequence public.shipment_order_seq start 1;

create table public.shipment_plans (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.shipment_plan_seq'),
  name text not null,
  status text not null default 'EN_CARGA' check (status in ('EN_CARGA','CONFIRMADA','PLANIFICADA','APROBADA','CERRADA','CANCELADA')),
  ship_date date,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create table public.shipment_orders (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.shipment_order_seq'),
  plan_id uuid not null references public.shipment_plans(id) on delete restrict,
  sale_id uuid references public.sales(id) on delete restrict,
  customer_name text not null,
  delivery_address text,
  maps_url text,
  contact_phone text,
  notes text,
  status text not null default 'PENDIENTE' check (status in ('PENDIENTE','PLANIFICADO','ENVIADO','ENTREGADO','CANCELADO')),
  total_weight_kg numeric(12,2),
  max_length_m numeric(8,2),
  load_order integer,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shipment_orders_plan_idx on public.shipment_orders(plan_id);
create index shipment_orders_sale_idx on public.shipment_orders(sale_id);

create table public.shipment_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.shipment_orders(id) on delete cascade,
  line_no integer not null,
  sale_line_id uuid references public.sale_lines(id) on delete restrict,
  variant_id uuid references public.product_variants(id) on delete restrict,
  code_text text,
  description text not null,
  qty_sold numeric(18,4) not null check (qty_sold > 0),
  unit_sold text,
  material_id text,
  piece_qty numeric(14,2),
  logistic_unit text,
  meters numeric(14,2),
  piece_length_m numeric(8,3),
  weight_kg numeric(14,2),
  warnings text[] not null default '{}',
  pickup_address_id uuid references public.logistics_addresses(id) on delete restrict,
  is_manual boolean not null default false,
  created_at timestamptz not null default now()
);
create index shipment_order_items_order_idx on public.shipment_order_items(order_id, line_no);

alter table public.shipment_plans enable row level security;
alter table public.shipment_orders enable row level security;
alter table public.shipment_order_items enable row level security;
do $$
declare t text;
begin
  foreach t in array array['shipment_plans','shipment_orders','shipment_order_items'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select private.has_permission(''logistics.read'')))', t||'_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.has_permission(''logistics.create'')))', t||'_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.has_permission(''logistics.update''))) with check ((select private.has_permission(''logistics.update'')))', t||'_update', t);
  end loop;
end $$;
create policy shipment_order_items_delete on public.shipment_order_items for delete to authenticated using ((select private.has_permission('logistics.update')));

create trigger shipment_plans_set_updated_at before update on public.shipment_plans for each row execute function private.set_updated_at();
create trigger shipment_orders_set_updated_at before update on public.shipment_orders for each row execute function private.set_updated_at();
select private.enable_audit('public.shipment_plans');
select private.enable_audit('public.shipment_orders');
select private.enable_audit('public.shipment_order_items');

create or replace function public.create_shipment_order(
  p_plan_id uuid, p_sale_id uuid, p_customer text, p_address text, p_maps_url text, p_phone text, p_notes text, p_items jsonb
) returns uuid language plpgsql security invoker set search_path = public as $$
declare v_order uuid; v_plan record; v_n integer := 0; it jsonb;
begin
  select * into v_plan from public.shipment_plans where id = p_plan_id and deleted_at is null for update;
  if not found then raise exception 'La planificación no existe.'; end if;
  if v_plan.status <> 'EN_CARGA' then raise exception 'La planificación ya no está en carga: reabrila para agregar pedidos.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then raise exception 'El pedido no tiene renglones.'; end if;
  if p_sale_id is not null and exists (select 1 from public.shipment_orders where plan_id = p_plan_id and sale_id = p_sale_id and status <> 'CANCELADO') then
    raise exception 'Esa venta ya está en esta planificación.';
  end if;
  insert into public.shipment_orders(plan_id, sale_id, customer_name, delivery_address, maps_url, contact_phone, notes)
  values (p_plan_id, p_sale_id, p_customer, nullif(p_address,''), nullif(p_maps_url,''), nullif(p_phone,''), nullif(p_notes,'')) returning id into v_order;
  for it in select * from jsonb_array_elements(p_items) loop
    v_n := v_n + 1;
    insert into public.shipment_order_items(order_id, line_no, sale_line_id, variant_id, code_text, description, qty_sold, unit_sold, material_id,
      piece_qty, logistic_unit, meters, piece_length_m, weight_kg, warnings, pickup_address_id, is_manual)
    values (v_order, v_n, nullif(it->>'sale_line_id','')::uuid, nullif(it->>'variant_id','')::uuid, it->>'code_text', it->>'description',
      (it->>'qty_sold')::numeric, it->>'unit_sold', it->>'material_id',
      nullif(it->>'piece_qty','')::numeric, it->>'logistic_unit', nullif(it->>'meters','')::numeric, nullif(it->>'piece_length_m','')::numeric,
      nullif(it->>'weight_kg','')::numeric,
      coalesce(array(select jsonb_array_elements_text(coalesce(it->'warnings','[]'::jsonb))), '{}'),
      nullif(it->>'pickup_address_id','')::uuid, coalesce((it->>'is_manual')::boolean, false));
  end loop;
  perform public.refresh_shipment_order_totals(v_order);
  update public.shipment_plans set updated_at = now() where id = p_plan_id;
  return v_order;
end $$;

create or replace function public.refresh_shipment_order_totals(p_order_id uuid) returns void
language sql security invoker set search_path = public as $$
  update public.shipment_orders o set
    total_weight_kg = (select sum(i.weight_kg) from public.shipment_order_items i where i.order_id = o.id),
    max_length_m = (select max(i.piece_length_m) from public.shipment_order_items i where i.order_id = o.id)
  where o.id = p_order_id;
$$;
revoke all on function public.create_shipment_order(uuid,uuid,text,text,text,text,text,jsonb) from anon, public;
revoke all on function public.refresh_shipment_order_totals(uuid) from anon, public;
grant execute on function public.create_shipment_order(uuid,uuid,text,text,text,text,text,jsonb) to authenticated;
grant execute on function public.refresh_shipment_order_totals(uuid) to authenticated;
