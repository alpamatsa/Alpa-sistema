drop view public.v_dash_monthly;
drop view public.v_dash_top;
drop view public.v_dash_sales_result;

create function public.dash_monthly(p_from date, p_to date, p_bucket text)
returns table (kind text, period date, n bigint, net numeric, total numeric)
language sql stable security invoker set search_path = '' as $$
  with b as (select case when p_bucket = 'year' then 'year' else 'month' end as u)
  select 'sales'::text, date_trunc((select u from b), s.sale_date)::date, count(*), sum(s.net_total), sum(s.total)
  from public.sales s
  where s.deleted_at is null and s.status <> 'cancelled' and (p_from is null or s.sale_date >= p_from) and (p_to is null or s.sale_date <= p_to)
  group by 2
  union all
  select 'purchases', date_trunc((select u from b), p.issue_date)::date, count(*),
         sum(case when p.doc_kind = 'credit_note' then -1 else 1 end * (coalesce(p.net_taxed,0) + coalesce(p.net_untaxed,0) + coalesce(p.net_exempt,0))),
         sum(case when p.doc_kind = 'credit_note' then -1 else 1 end * p.total)
  from public.v_purchase_document_list p
  where (p_from is null or p.issue_date >= p_from) and (p_to is null or p.issue_date <= p_to)
  group by 2
  union all
  select 'expenses', date_trunc((select u from b), e.expense_date)::date, count(*), sum(e.amount), sum(e.amount)
  from public.v_expense_list e
  where (p_from is null or e.expense_date >= p_from) and (p_to is null or e.expense_date <= p_to)
  group by 2;
$$;

create function public.dash_top(p_from date, p_to date)
returns table (kind text, name text, n bigint, total numeric)
language sql stable security invoker set search_path = '' as $$
  with x as (
    select 'customer'::text as kind, coalesce(s.customer_name, 'Sin cliente') as name, count(*) as n, sum(s.total) as total
    from public.v_sale_list s
    where s.status <> 'cancelled' and (p_from is null or s.sale_date >= p_from) and (p_to is null or s.sale_date <= p_to) group by 2
    union all
    select 'supplier', coalesce(p.supplier_name, 'Sin proveedor'), count(*), sum(case when p.doc_kind = 'credit_note' then -1 else 1 end * p.total)
    from public.v_purchase_document_list p
    where (p_from is null or p.issue_date >= p_from) and (p_to is null or p.issue_date <= p_to) group by 2
    union all
    select 'expense_category', e.category_name, count(*), sum(e.amount)
    from public.v_expense_list e
    where (p_from is null or e.expense_date >= p_from) and (p_to is null or e.expense_date <= p_to) group by 2
  ), r as (select x.*, row_number() over (partition by x.kind order by x.total desc nulls last) as rn from x)
  select r.kind, r.name, r.n, r.total from r where r.rn <= 40;
$$;

create function public.dash_quotes(p_from date, p_to date)
returns table (status text, n bigint, total numeric)
language sql stable security invoker set search_path = '' as $$
  select q.status, count(*), sum(q.total) from public.v_quote_list q
  where (p_from is null or q.issue_date >= p_from) and (p_to is null or q.issue_date <= p_to) group by 1;
$$;

create function public.dash_sales_result(p_from date, p_to date, p_bucket text)
returns table (period date, net numeric, cmv numeric, result numeric)
language sql stable security invoker set search_path = '' as $$
  select date_trunc(case when p_bucket = 'year' then 'year' else 'month' end, s.sale_date)::date, sum(l.net_total), sum(c.cmv_total), sum(c.result)
  from public.sale_line_costs c
  join public.sale_lines l on l.id = c.line_id
  join public.sales s on s.id = l.sale_id
  where s.deleted_at is null and s.status <> 'cancelled' and (p_from is null or s.sale_date >= p_from) and (p_to is null or s.sale_date <= p_to)
  group by 1;
$$;

revoke all on function public.dash_monthly(date, date, text), public.dash_top(date, date), public.dash_quotes(date, date), public.dash_sales_result(date, date, text) from public, anon;
grant execute on function public.dash_monthly(date, date, text), public.dash_top(date, date), public.dash_quotes(date, date), public.dash_sales_result(date, date, text) to authenticated;
