-- 016: pagos vinculados a pedidos + vista de pedidos con saldo.
alter table public.supplier_payments add column order_id uuid references public.purchase_orders(id) on delete set null;
create index supplier_payments_order_idx on public.supplier_payments(order_id);

update public.supplier_payments p set order_id = o.entity_id
from public.external_refs e
join public.external_refs o on o.import_row_id = e.import_row_id and o.entity_type = 'purchase_order' and o.source_system = 'kocmat_planilla'
where e.entity_type = 'supplier_payment' and e.source_system = 'kocmat_planilla' and e.entity_id = p.id;

create view public.v_purchase_order_list with (security_invoker = true) as
select o.id, o.code, o.order_date, o.status, o.currency_code, o.external_ref, o.amount_total, o.amount_confirmed,
       o.requested_by_text, o.notes, o.supplier_id, sp.code as supplier_code, pa.name as supplier_name,
       coalesce(pay.paid, 0) as paid_amount, pay.last_paid_at, coalesce(pay.n, 0) as payments_count,
       coalesce(pay.missing_info, 0) as payments_to_confirm,
       case when o.amount_total is null then null else o.amount_total - coalesce(pay.paid, 0) end as balance,
       (select string_agg(l.description || ' x' || trim(trailing '.' from trim(trailing '0' from l.quantity::text)), ' · ' order by l.created_at)
          from public.purchase_order_lines l where l.order_id = o.id) as items_text
from public.purchase_orders o
join public.supplier_profiles sp on sp.party_id = o.supplier_id
join public.parties pa on pa.id = o.supplier_id
left join lateral (
  select sum(p.amount) paid, max(p.paid_at) last_paid_at, count(*) n,
         count(*) filter (where p.paid_at is null or p.exchange_rate is null) missing_info
  from public.supplier_payments p where p.order_id = o.id) pay on true
where o.deleted_at is null;
revoke all on public.v_purchase_order_list from anon;
grant select on public.v_purchase_order_list to authenticated;
