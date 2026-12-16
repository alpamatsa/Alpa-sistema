create view public.v_stock_overview with (security_invoker = true) as
select v.id as variant_id, v.code as variant_code, v.name as variant_name, v.status as variant_status, u.code as unit_code,
       w.id as warehouse_id, w.name as warehouse_name,
       coalesce((select sum(m.quantity) from public.stock_movements m where m.variant_id = v.id and m.warehouse_id = w.id), 0) as quantity,
       (select max(m.movement_date) from public.stock_movements m where m.variant_id = v.id and m.warehouse_id = w.id) as last_movement
from public.product_variants v
join public.products p on p.id = v.product_id and p.deleted_at is null and p.kind = 'product'
join public.units u on u.id = p.stock_unit_id
cross join public.warehouses w
where v.deleted_at is null and w.is_active;
revoke all on public.v_stock_overview from anon;