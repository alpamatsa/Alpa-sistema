-- =========================================================
-- LISTAS DE PRECIOS (de proveedor = costos; de venta = precios al cliente)
-- =========================================================
create table public.price_lists (
  id           uuid primary key default gen_random_uuid(),
  code         text not null unique check (btrim(code) <> ''),
  name         text not null check (btrim(name) <> ''),
  list_type    text not null check (list_type in ('supplier','sales')),
  supplier_id  uuid references public.supplier_profiles(party_id) on delete restrict,
  currency_code text not null references public.currencies(code),
  valid_from   date,
  valid_to     date,
  source       text,                      -- archivo o documento de origen
  notes        text,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check ((list_type = 'supplier') = (supplier_id is not null)),
  check (valid_to is null or valid_from is null or valid_to >= valid_from)
);
create index price_lists_supplier_idx on public.price_lists (supplier_id);
create index price_lists_currency_idx on public.price_lists (currency_code);

-- Cada precio guarda SU unidad: un proveedor puede cotizar el deck por m2 y los perfiles por unidad.
-- Los precios NO se editan: un cambio es una fila nueva con su vigencia (asi se arma el historial).
create table public.price_list_items (
  id               uuid primary key default gen_random_uuid(),
  price_list_id    uuid not null references public.price_lists(id) on delete restrict,
  variant_id       uuid not null references public.product_variants(id) on delete restrict,
  price            numeric(18,4) not null check (price >= 0),
  price_unit_id    uuid not null references public.units(id),
  includes_vat     boolean not null default false,
  markup_pct       numeric(8,4) check (markup_pct is null or markup_pct >= 0),
  max_discount_pct numeric(6,4) check (max_discount_pct is null or (max_discount_pct >= 0 and max_discount_pct <= 100)),
  valid_from       date not null default current_date,
  valid_to         date,
  notes            text,
  created_at       timestamptz not null default now(),
  check (valid_to is null or valid_to >= valid_from),
  unique (price_list_id, variant_id, price_unit_id, valid_from)
);
create index price_list_items_variant_idx on public.price_list_items (variant_id);
create index price_list_items_unit_idx    on public.price_list_items (price_unit_id);

create or replace function private.protect_price_items()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.price_list_id    is distinct from old.price_list_id
  or new.variant_id       is distinct from old.variant_id
  or new.price            is distinct from old.price
  or new.price_unit_id    is distinct from old.price_unit_id
  or new.includes_vat     is distinct from old.includes_vat
  or new.markup_pct       is distinct from old.markup_pct
  or new.max_discount_pct is distinct from old.max_discount_pct
  or new.valid_from       is distinct from old.valid_from then
    raise exception 'Los precios no se modifican: cargue una fila nueva con su vigencia. Solo se puede cerrar la vigencia (valid_to) o editar notas.';
  end if;
  return new;
end;
$$;
create trigger price_list_items_protect before update on public.price_list_items
  for each row execute function private.protect_price_items();
create trigger price_lists_set_updated_at before update on public.price_lists
  for each row execute function private.set_updated_at();

-- Cliente con lista de venta por defecto
alter table public.customer_profiles add column default_price_list_id uuid references public.price_lists(id) on delete set null;
create index customer_profiles_price_list_idx on public.customer_profiles (default_price_list_id);

-- =========================================================
-- ACCESO: las listas de proveedor (costos) solo las ve quien puede ver proveedores
-- =========================================================
create or replace function private.price_list_access(p_list_id uuid, p_action text)
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select private.has_permission('price_lists.' || p_action)
     and exists (
       select 1 from public.price_lists pl
       where pl.id = p_list_id
         and (pl.list_type = 'sales' or private.has_permission('suppliers.read'))
     );
$$;
grant execute on function private.price_list_access(uuid, text) to authenticated, service_role;

alter table public.price_lists      enable row level security;
alter table public.price_list_items enable row level security;

create policy price_lists_select on public.price_lists for select to authenticated
  using ((select private.has_permission('price_lists.read'))
         and (list_type = 'sales' or (select private.has_permission('suppliers.read'))));
create policy price_lists_insert on public.price_lists for insert to authenticated
  with check ((select private.has_permission('price_lists.create'))
              and (list_type = 'sales' or (select private.has_permission('suppliers.read'))));
create policy price_lists_update on public.price_lists for update to authenticated
  using ((select private.has_permission('price_lists.update'))
         and (list_type = 'sales' or (select private.has_permission('suppliers.read'))))
  with check ((select private.has_permission('price_lists.update'))
              and (list_type = 'sales' or (select private.has_permission('suppliers.read'))));

create policy price_list_items_select on public.price_list_items for select to authenticated
  using (private.price_list_access(price_list_id, 'read'));
create policy price_list_items_insert on public.price_list_items for insert to authenticated
  with check (private.price_list_access(price_list_id, 'create'));
create policy price_list_items_update on public.price_list_items for update to authenticated
  using (private.price_list_access(price_list_id, 'update'))
  with check (private.price_list_access(price_list_id, 'update'));
-- sin policy de delete: el historial de precios no se borra

-- Precio vigente hoy por lista, variante y unidad
create view public.v_current_prices with (security_invoker = true) as
select distinct on (i.price_list_id, i.variant_id, i.price_unit_id)
  i.id as item_id, i.price_list_id, l.code as list_code, l.list_type, l.supplier_id, l.currency_code,
  i.variant_id, i.price, i.price_unit_id, i.includes_vat, i.markup_pct, i.max_discount_pct, i.valid_from
from public.price_list_items i
join public.price_lists l on l.id = i.price_list_id
where l.is_active
  and i.valid_from <= current_date
  and (i.valid_to is null or i.valid_to >= current_date)
order by i.price_list_id, i.variant_id, i.price_unit_id, i.valid_from desc;

-- =========================================================
-- CALIDAD DE DATOS: que le falta a cada registro (alimenta la planilla de completado)
-- =========================================================
create view public.v_party_data_quality with (security_invoker = true) as
select
  p.id as party_id, p.name,
  (cp.party_id is not null) as is_customer,
  (sp.party_id is not null) as is_supplier,
  array_remove(array[
    case when p.cuit is null then 'cuit' end,
    case when p.vat_condition is null then 'condicion_iva' end,
    case when not exists (select 1 from public.party_contacts c where c.party_id = p.id and c.deleted_at is null) then 'contacto' end,
    case when not exists (select 1 from public.party_contacts c where c.party_id = p.id and c.deleted_at is null and c.email is not null) then 'email' end,
    case when not exists (select 1 from public.party_contacts c where c.party_id = p.id and c.deleted_at is null and (c.phone is not null or c.mobile is not null)) then 'telefono' end,
    case when not exists (select 1 from public.party_addresses a where a.party_id = p.id and a.is_active) then 'direccion' end,
    case when sp.party_id is not null and sp.category_id is null then 'categoria' end
  ], null) as missing
from public.parties p
left join public.customer_profiles cp on cp.party_id = p.id
left join public.supplier_profiles sp on sp.party_id = p.id
where p.deleted_at is null;

create view public.v_variant_data_quality with (security_invoker = true) as
select
  e.variant_id, e.code, e.name, e.status,
  array_remove(array[
    case when e.category_id is null then 'categoria' end,
    case when e.kind = 'product' and e.brand_id is null then 'marca' end,
    case when e.kind = 'product' and e.default_supplier_id is null then 'proveedor' end,
    case when e.stock_unit_id is null or e.sale_unit_id is null or e.purchase_unit_id is null then 'unidades' end,
    case when e.kind = 'product' and e.weight_kg is null then 'peso' end,
    case when e.kind = 'product' and e.length_mm is null then 'largo' end,
    case when e.vat_rate_sale_id is null or e.vat_rate_purchase_id is null then 'iva' end
  ], null) as missing
from public.product_variants_effective e;

-- =========================================================
-- AUDITORIA
-- =========================================================
select private.enable_audit('public.price_lists');
select private.enable_audit('public.price_list_items');
