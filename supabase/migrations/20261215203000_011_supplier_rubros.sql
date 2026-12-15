-- =========================================================
-- RUBROS DE PROVEEDOR: se deducen de los productos que cada proveedor ofrece
-- (ej: Mixawood -> Deck, PHR, Siding, Wall Panel). No se cargan a mano.
-- =========================================================
create view public.v_supplier_rubros with (security_invoker = true) as
select p.default_supplier_id as supplier_id,
       array_agg(distinct c.name order by c.name) as rubros
from public.products p
join public.product_categories c on c.id = p.category_id
where p.default_supplier_id is not null and p.deleted_at is null
group by p.default_supplier_id;

-- La categoria de proveedor deja de figurar como faltante si ya tiene rubros deducidos de sus productos
create or replace view public.v_party_data_quality with (security_invoker = true) as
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
    case when sp.party_id is not null and sp.category_id is null
              and not exists (select 1 from public.v_supplier_rubros r where r.supplier_id = p.id) then 'categoria' end
  ], null) as missing
from public.parties p
left join public.customer_profiles cp on cp.party_id = p.id
left join public.supplier_profiles sp on sp.party_id = p.id
where p.deleted_at is null;
