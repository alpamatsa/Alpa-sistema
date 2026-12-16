alter table public.sales add column quote_id uuid references public.quotes(id);
create unique index sales_quote_id_active_uq on public.sales(quote_id) where quote_id is not null and deleted_at is null and status <> 'cancelled';

create function public.convert_quote_to_sale(p_quote_id uuid, p_sale_date date default null, p_notes text default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  q public.quotes%rowtype; v_id uuid; v_number bigint; v_net numeric; v_total numeric;
begin
  select * into q from public.quotes where id = p_quote_id and deleted_at is null for update;
  if not found then raise exception 'El presupuesto no existe o no tenes acceso.'; end if;
  if q.status = 'converted' or exists (select 1 from public.sales s where s.quote_id = q.id and s.deleted_at is null and s.status <> 'cancelled') then
    raise exception 'Este presupuesto ya fue convertido en venta.';
  end if;
  if q.customer_id is null then raise exception 'El presupuesto no tiene un cliente vinculado.'; end if;
  if not exists (select 1 from public.quote_lines l where l.quote_id = q.id) then raise exception 'El presupuesto no tiene productos cargados.'; end if;

  insert into public.sales(number, sale_date, voucher_type, customer_id, customer_name_text, currency_code, status, notes, source_system, quote_id)
  values (nextval('public.sale_number_seq'), coalesce(p_sale_date, current_date), 'Venta', q.customer_id, q.customer_name_text, coalesce(q.currency_code, 'ARS'), 'confirmed',
          coalesce(nullif(trim(p_notes), ''), 'Desde el presupuesto ' || q.code), 'alpa', q.id)
  returning id, number into v_id, v_number;

  insert into public.sale_lines(sale_id, line_no, variant_id, code_text, description, quantity, unit_price, net_total, total)
  select v_id, l.line_no, l.variant_id, l.code_text, l.description, l.quantity, l.unit_price,
         round(l.quantity * l.unit_price * (1 - l.discount_pct / 100), 2),
         round(round(l.quantity * l.unit_price * (1 - l.discount_pct / 100), 2) * (1 + l.vat_rate / 100), 2)
  from public.quote_lines l where l.quote_id = q.id order by l.line_no;

  select sum(net_total), sum(total) into v_net, v_total from public.sale_lines where sale_id = v_id;
  update public.sales set net_total = v_net, total = v_total where id = v_id;
  update public.quotes set status = 'converted' where id = q.id;
  return jsonb_build_object('id', v_id, 'number', v_number);
end $$;
revoke all on function public.convert_quote_to_sale(uuid, date, text) from public, anon;
grant execute on function public.convert_quote_to_sale(uuid, date, text) to authenticated;
