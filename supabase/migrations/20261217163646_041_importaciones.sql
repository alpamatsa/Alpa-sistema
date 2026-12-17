-- Importaciones del exterior (embarques): pedido, costos de nacionalización y costo final por producto.
-- Reglas (pendientes de validación): los impuestos recuperables (IVA de importación y percepciones) NO se cargan como costo;
-- el costo se reparte entre los productos en proporción al valor de cada uno; moneda original y tipo de cambio siempre guardados.
create sequence public.import_shipment_seq start 1;

create table public.import_shipments (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.import_shipment_seq'),
  supplier_id uuid references public.parties(id) on delete restrict,
  supplier_name_text text,
  reference text,
  incoterm text,
  status text not null default 'PEDIDO' check (status in ('PEDIDO','EN_PRODUCCION','EN_TRANSITO','EN_ADUANA','EN_DEPOSITO','CERRADO','CANCELADO')),
  order_date date, ship_date date, eta_date date, arrival_date date,
  container_text text,
  currency_code text not null default 'USD' check (currency_code in ('USD','CNY','EUR','ARS')),
  exchange_rate numeric(18,6) check (exchange_rate is null or exchange_rate > 0),
  exchange_rate_source text,
  notes text,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index import_shipments_supplier_idx on public.import_shipments(supplier_id);

create table public.import_shipment_items (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.import_shipments(id) on delete restrict,
  line_no integer not null,
  variant_id uuid references public.product_variants(id) on delete restrict,
  code_text text,
  description text not null,
  quantity numeric(18,4) not null check (quantity > 0),
  unit_price numeric(18,4) not null check (unit_price >= 0),
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index import_shipment_items_ship_idx on public.import_shipment_items(shipment_id, line_no);

create table public.import_shipment_costs (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.import_shipments(id) on delete restrict,
  concept text not null check (concept in ('FLETE_INTERNACIONAL','ADUANA','DESPACHANTE_PUERTO','FLETE_LOCAL','OTRO')),
  description text,
  amount numeric(18,2) not null check (amount >= 0),
  currency_code text not null default 'USD' check (currency_code in ('USD','CNY','EUR','ARS')),
  exchange_rate numeric(18,6) check (exchange_rate is null or exchange_rate > 0),
  cost_date date,
  supplier_text text,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint import_cost_rate_chk check (currency_code = 'ARS' or exchange_rate is not null)
);
create index import_shipment_costs_ship_idx on public.import_shipment_costs(shipment_id);

alter table public.import_shipments enable row level security;
alter table public.import_shipment_items enable row level security;
alter table public.import_shipment_costs enable row level security;
do $$ declare t text; begin
  foreach t in array array['import_shipments','import_shipment_items','import_shipment_costs'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select private.has_permission(''purchases.read'')))', t||'_read', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select private.has_permission(''purchases.create'')))', t||'_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select private.has_permission(''purchases.update''))) with check ((select private.has_permission(''purchases.update'')))', t||'_update', t);
  end loop;
end $$;
create trigger import_shipments_set_updated_at before update on public.import_shipments for each row execute function private.set_updated_at();
select private.enable_audit('public.import_shipments');
select private.enable_audit('public.import_shipment_items');
select private.enable_audit('public.import_shipment_costs');

-- Costo final por producto: la mercadería en pesos (al tipo de cambio del embarque) más su parte de los costos, repartida por valor.
create view public.v_import_item_costs with (security_invoker = true) as
with it as (
  select i.id, i.shipment_id, i.line_no, i.variant_id, i.code_text, i.description, i.quantity, i.unit_price,
         i.quantity * i.unit_price as fob_total, s.currency_code,
         coalesce(s.exchange_rate, case when s.currency_code = 'ARS' then 1 end) as rate
  from public.import_shipment_items i join public.import_shipments s on s.id = i.shipment_id
  where i.deleted_at is null and s.deleted_at is null
), tot as (select shipment_id, sum(fob_total) as fob_sum from it group by shipment_id),
cst as (
  select shipment_id, sum(amount * coalesce(exchange_rate, case when currency_code = 'ARS' then 1 end)) as costs_ars
  from public.import_shipment_costs where deleted_at is null group by shipment_id
)
select it.id, it.shipment_id, it.line_no, it.variant_id, it.code_text, it.description, it.quantity, it.unit_price, it.fob_total, it.currency_code,
       it.fob_total * it.rate as goods_ars,
       case when tot.fob_sum > 0 then coalesce(cst.costs_ars, 0) * it.fob_total / tot.fob_sum end as allocated_costs_ars,
       case when it.rate is not null and tot.fob_sum > 0 then it.fob_total * it.rate + coalesce(cst.costs_ars, 0) * it.fob_total / tot.fob_sum end as landed_total_ars,
       case when it.rate is not null and tot.fob_sum > 0 then (it.fob_total * it.rate + coalesce(cst.costs_ars, 0) * it.fob_total / tot.fob_sum) / it.quantity end as landed_unit_ars
from it join tot on tot.shipment_id = it.shipment_id left join cst on cst.shipment_id = it.shipment_id;

create view public.v_import_shipment_list with (security_invoker = true) as
select s.id, s.number, s.status, s.supplier_id, coalesce(p.name, s.supplier_name_text) as supplier_name, s.reference, s.incoterm,
       s.order_date, s.ship_date, s.eta_date, s.arrival_date, s.container_text, s.currency_code, s.exchange_rate,
       (select count(*) from public.import_shipment_items i where i.shipment_id = s.id and i.deleted_at is null) as item_count,
       (select coalesce(sum(i.quantity * i.unit_price), 0) from public.import_shipment_items i where i.shipment_id = s.id and i.deleted_at is null) as fob_total,
       (select sum(c.amount * coalesce(c.exchange_rate, case when c.currency_code = 'ARS' then 1 end)) from public.import_shipment_costs c where c.shipment_id = s.id and c.deleted_at is null) as costs_ars
from public.import_shipments s left join public.parties p on p.id = s.supplier_id
where s.deleted_at is null;

revoke all on public.v_import_item_costs, public.v_import_shipment_list from anon, public;
grant select on public.v_import_item_costs, public.v_import_shipment_list to authenticated;
