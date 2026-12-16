-- 017: la vista de compras expone todas las columnas del comprobante (para elegir cuales mostrar en pantalla).
create or replace view public.v_purchase_document_list with (security_invoker = true) as
select
  d.id, d.code, d.issue_date, d.due_date, d.doc_kind, d.is_fiscal, d.invoice_type, d.point_of_sale, d.doc_number,
  d.currency_code, d.currency_confirmed, d.total, d.legacy_paid, d.legacy_status, d.payment_method_text,
  d.products_text, d.internal_note, d.created_by_text,
  d.supplier_id, s.name as supplier_name, sp.code as supplier_code, pc.name as category_name,
  d.category_id, d.exchange_rate, d.service_from, d.service_to, d.subtotal, d.discount,
  d.net_untaxed, d.net_exempt, d.net_taxed, d.vat_2_5, d.vat_5, d.vat_10_5, d.vat_21, d.vat_27,
  d.perc_vat, d.perc_iibb, d.other_taxes
from public.purchase_documents d
join public.parties s on s.id = d.supplier_id
join public.supplier_profiles sp on sp.party_id = d.supplier_id
left join public.party_categories pc on pc.id = d.category_id
where d.deleted_at is null;
