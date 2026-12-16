-- 015: fechas a confirmar. Datos historicos sin fecha no se inventan: quedan vacios y se completan a mano.
alter table public.purchase_orders alter column order_date drop not null;
alter table public.supplier_payments alter column paid_at drop not null;
