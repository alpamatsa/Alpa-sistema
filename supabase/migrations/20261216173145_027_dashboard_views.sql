create view public.v_dash_monthly with (security_invoker = true) as
select 'sales'::text as kind, date_trunc('month', s.sale_date)::date as month, count(*) as n,
       sum(s.net_total) as net, sum(s.total) as total
from public.sales s where s.deleted_at is null and s.status <> 'cancelled' group by 2
union all
select 'purchases', date_trunc('month', p.issue_date)::date, count(*),
       sum(case when p.doc_kind = 'credit_note' then -1 else 1 end * (coalesce(p.net_taxed,0) + coalesce(p.net_untaxed,0) + coalesce(p.net_exempt,0))),
       sum(case when p.doc_kind = 'credit_note' then -1 else 1 end * p.total)
from public.v_purchase_document_list p group by 2
union all
select 'expenses', date_trunc('month', e.expense_date)::date, count(*), sum(e.amount), sum(e.amount)
from public.v_expense_list e group by 2;

create view public.v_dash_top with (security_invoker = true) as
select 'customer'::text as kind, extract(year from s.sale_date)::int as year, coalesce(s.customer_name, 'Sin cliente') as name, count(*) as n, sum(s.total) as total
from public.v_sale_list s where s.status <> 'cancelled' group by 2, 3
union all
select 'supplier', extract(year from p.issue_date)::int, coalesce(p.supplier_name, 'Sin proveedor'), count(*),
       sum(case when p.doc_kind = 'credit_note' then -1 else 1 end * p.total)
from public.v_purchase_document_list p group by 2, 3
union all
select 'expense_category', extract(year from e.expense_date)::int, e.category_name, count(*), sum(e.amount)
from public.v_expense_list e group by 2, 3;

create view public.v_dash_sales_result with (security_invoker = true) as
select date_trunc('month', s.sale_date)::date as month, sum(l.net_total) as net, sum(c.cmv_total) as cmv, sum(c.result) as result
from public.sale_line_costs c
join public.sale_lines l on l.id = c.line_id
join public.sales s on s.id = l.sale_id
where s.deleted_at is null and s.status <> 'cancelled' group by 1;

revoke all on public.v_dash_monthly, public.v_dash_top, public.v_dash_sales_result from anon;
grant select on public.v_dash_monthly, public.v_dash_top, public.v_dash_sales_result to authenticated;
