-- =========================================================
-- VISTAS DE LISTADO: cada pantalla trae todo con UNA sola consulta (antes eran 4 o 5 viajes a la base)
-- security_invoker: respetan los permisos y RLS de quien consulta.
-- =========================================================
create view public.v_party_list with (security_invoker = true) as
select
  p.id as party_id, p.name, p.party_type, p.cuit, p.vat_condition,
  cp.code as customer_code, sp.code as supplier_code,
  (cp.party_id is not null) as is_customer,
  (sp.party_id is not null) as is_supplier,
  pc.name as category_name,
  coalesce(r.rubros, '{}'::text[]) as rubros,
  (select count(*) from public.party_contacts c where c.party_id = p.id and c.deleted_at is null) as contacts,
  q.missing
from public.parties p
left join public.customer_profiles cp on cp.party_id = p.id
left join public.supplier_profiles sp on sp.party_id = p.id
left join public.party_categories pc on pc.id = sp.category_id
left join public.v_supplier_rubros r on r.supplier_id = p.id
left join public.v_party_data_quality q on q.party_id = p.id
where p.deleted_at is null;

create view public.v_product_list with (security_invoker = true) as
select
  e.variant_id, e.code, e.name, e.status, e.kind,
  e.length_mm, e.width_mm, e.thickness_mm, e.weight_kg, e.weight_basis,
  s.name as supplier_name,
  q.missing
from public.product_variants_effective e
left join public.parties s on s.id = e.default_supplier_id
left join public.v_variant_data_quality q on q.variant_id = e.variant_id;

create view public.v_purchase_document_list with (security_invoker = true) as
select
  d.id, d.code, d.issue_date, d.due_date, d.doc_kind, d.is_fiscal, d.invoice_type, d.point_of_sale, d.doc_number,
  d.currency_code, d.currency_confirmed, d.total, d.legacy_paid, d.legacy_status, d.payment_method_text,
  d.products_text, d.internal_note, d.created_by_text,
  d.supplier_id, s.name as supplier_name, sp.code as supplier_code, pc.name as category_name
from public.purchase_documents d
join public.parties s on s.id = d.supplier_id
join public.supplier_profiles sp on sp.party_id = d.supplier_id
left join public.party_categories pc on pc.id = d.category_id
where d.deleted_at is null;
