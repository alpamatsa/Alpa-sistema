create or replace function public.dash_monthly(p_from date, p_to date, p_bucket text)
 returns table(kind text, period date, n bigint, net numeric, total numeric)
 language sql
 stable
 set search_path to ''
as $function$
  with b as (select case when p_bucket = 'year' then 'year' when p_bucket = 'day' then 'day' else 'month' end as u)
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
$function$;

create or replace function public.dash_sales_result(p_from date, p_to date, p_bucket text)
 returns table(period date, net numeric, cmv numeric, result numeric)
 language sql
 stable
 set search_path to ''
as $function$
  select date_trunc(case when p_bucket = 'year' then 'year' when p_bucket = 'day' then 'day' else 'month' end, s.sale_date)::date, sum(l.net_total), sum(c.cmv_total), sum(c.result)
  from public.sale_line_costs c
  join public.sale_lines l on l.id = c.line_id
  join public.sales s on s.id = l.sale_id
  where s.deleted_at is null and s.status <> 'cancelled' and (p_from is null or s.sale_date >= p_from) and (p_to is null or s.sale_date <= p_to)
  group by 1;
$function$;
