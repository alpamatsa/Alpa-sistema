-- 018: las vistas de listados (clientes/proveedores y productos) exponen todos los datos para elegir columnas en pantalla.
create or replace view public.v_party_list with (security_invoker = true) as
select
  p.id as party_id, p.name, p.party_type, p.cuit, p.vat_condition,
  cp.code as customer_code, sp.code as supplier_code,
  (cp.party_id is not null) as is_customer, (sp.party_id is not null) as is_supplier,
  pc.name as category_name,
  coalesce(r.rubros, '{}'::text[]) as rubros,
  (select count(*) from public.party_contacts c where c.party_id = p.id and c.deleted_at is null) as contacts,
  q.missing,
  p.legal_name, p.dni, p.website, p.notes as party_notes, p.is_active, p.created_at,
  cp.payment_terms_days, sp.payment_terms, sp.lead_time_days, coalesce(cp.notes, sp.notes) as profile_notes,
  ct.name as contact_name, ct."position" as contact_position, ct.email as contact_email, ct.phone as contact_phone, ct.mobile as contact_mobile,
  ad.street, ad.locality, ad.province, ad.postal_code,
  (select count(*) from public.party_addresses a where a.party_id = p.id and a.is_active) as addresses
from public.parties p
left join public.customer_profiles cp on cp.party_id = p.id
left join public.supplier_profiles sp on sp.party_id = p.id
left join public.party_categories pc on pc.id = sp.category_id
left join public.v_supplier_rubros r on r.supplier_id = p.id
left join public.v_party_data_quality q on q.party_id = p.id
left join lateral (
  select c.name, c."position", c.email, c.phone, c.mobile from public.party_contacts c
  where c.party_id = p.id and c.deleted_at is null order by c.is_primary desc, c.created_at limit 1) ct on true
left join lateral (
  select a.street, a.locality, a.province, a.postal_code from public.party_addresses a
  where a.party_id = p.id and a.is_active order by a.is_primary desc, a.created_at limit 1) ad on true
where p.deleted_at is null;

create or replace view public.v_product_list with (security_invoker = true) as
select
  e.variant_id, e.code, e.name, e.status, e.kind, e.length_mm, e.width_mm, e.thickness_mm, e.weight_kg, e.weight_basis,
  s.name as supplier_name, q.missing,
  e.color, e.quality, e.finish, pv.supplier_sku, pv.barcode, pr.code as product_code, e.product_name,
  pcat.name as category_name, b.name as brand_name, pr.description,
  e.pieces_per_m2, e.pieces_per_box, e.m2_per_box,
  us.symbol as stock_unit, usa.symbol as sale_unit, up.symbol as purchase_unit,
  vs.rate as vat_sale_rate, vp.rate as vat_purchase_rate, pv.created_at
from public.product_variants_effective e
join public.product_variants pv on pv.id = e.variant_id
join public.products pr on pr.id = e.product_id
left join public.parties s on s.id = e.default_supplier_id
left join public.v_variant_data_quality q on q.variant_id = e.variant_id
left join public.product_categories pcat on pcat.id = e.category_id
left join public.brands b on b.id = e.brand_id
left join public.units us on us.id = e.stock_unit_id
left join public.units usa on usa.id = e.sale_unit_id
left join public.units up on up.id = e.purchase_unit_id
left join public.vat_rates vs on vs.id = e.vat_rate_sale_id
left join public.vat_rates vp on vp.id = e.vat_rate_purchase_id;
