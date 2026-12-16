-- 025: alta de clientes/proveedores y de ventas, cada una en una sola operacion (con los permisos de quien llama).
create sequence if not exists public.sale_number_seq start 100001;
-- Las ventas creadas en este sistema numeran desde 100001 para no chocar con los Id de Contagram (pendiente de validacion).

create or replace function public.create_party(p_kind text, p jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid; v_code text;
  v_name text := trim(coalesce(p->>'name', ''));
  v_cuit text := nullif(regexp_replace(coalesce(p->>'cuit', ''), '\D', '', 'g'), '');
  v_type text := coalesce(nullif(p->>'party_type', ''), 'person');
begin
  if p_kind not in ('customer', 'supplier') then raise exception 'Tipo no valido.'; end if;
  if v_name = '' then raise exception 'El nombre es obligatorio.'; end if;
  if v_type not in ('person', 'company') then raise exception 'Elegi persona o empresa.'; end if;
  if v_cuit is not null and v_cuit !~ '^[0-9]{11}$' then raise exception 'El CUIT tiene que tener 11 numeros.'; end if;
  if v_cuit is not null and exists (
       select 1 from public.parties pa
       where pa.cuit = v_cuit and pa.deleted_at is null
         and exists (select 1 from public.customer_profiles c where c.party_id = pa.id and p_kind = 'customer'
                     union all select 1 from public.supplier_profiles s where s.party_id = pa.id and p_kind = 'supplier')) then
    raise exception 'Ya existe un % con ese CUIT.', case when p_kind = 'customer' then 'cliente' else 'proveedor' end;
  end if;

  insert into public.parties(party_type, name, legal_name, cuit, dni, vat_condition, website, notes)
  values (v_type, v_name, nullif(trim(p->>'legal_name'), ''), v_cuit, nullif(trim(p->>'dni'), ''), nullif(p->>'vat_condition', ''),
          nullif(trim(p->>'website'), ''), nullif(trim(p->>'notes'), ''))
  returning id into v_id;

  if p_kind = 'customer' then
    insert into public.customer_profiles(party_id) values (v_id) returning code into v_code;
  else
    insert into public.supplier_profiles(party_id) values (v_id) returning code into v_code;
  end if;

  if coalesce(p#>>'{contact,name}', p#>>'{contact,email}', p#>>'{contact,phone}', p#>>'{contact,mobile}', p#>>'{contact,position}', '') <> '' then
    insert into public.party_contacts(party_id, name, position, email, phone, mobile, is_primary)
    values (v_id, coalesce(nullif(trim(p#>>'{contact,name}'), ''), v_name), nullif(trim(p#>>'{contact,position}'), ''), nullif(trim(p#>>'{contact,email}'), ''),
            nullif(trim(p#>>'{contact,phone}'), ''), nullif(trim(p#>>'{contact,mobile}'), ''), true);
  end if;
  if coalesce(p#>>'{address,street}', p#>>'{address,locality}', p#>>'{address,province}', p#>>'{address,postal_code}', '') <> '' then
    insert into public.party_addresses(party_id, address_type, street, locality, province, postal_code, country, is_primary)
    values (v_id, 'fiscal', nullif(trim(p#>>'{address,street}'), ''), nullif(trim(p#>>'{address,locality}'), ''), nullif(trim(p#>>'{address,province}'), ''),
            nullif(trim(p#>>'{address,postal_code}'), ''), 'AR', true);
  end if;
  return jsonb_build_object('id', v_id, 'code', v_code);
end $$;
revoke all on function public.create_party(text, jsonb) from public, anon;
grant execute on function public.create_party(text, jsonb) to authenticated;

create or replace function public.create_sale(p jsonb)
returns jsonb
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_customer uuid := nullif(p->>'customer_id', '')::uuid;
  v_name text; v_id uuid; v_number bigint; v_net numeric; v_total numeric;
begin
  if v_customer is null then raise exception 'Elegi un cliente.'; end if;
  select pa.name into v_name from public.parties pa join public.customer_profiles cp on cp.party_id = pa.id where pa.id = v_customer;
  if not found then raise exception 'El cliente no existe o no tenes acceso.'; end if;
  if jsonb_typeof(p->'lines') <> 'array' or jsonb_array_length(p->'lines') = 0 then raise exception 'Agrega al menos un producto.'; end if;

  create temp table tmp_sale_lines on commit drop as
  select o.ord::int as line_no, nullif(e->>'variant_id', '')::uuid as variant_id, trim(e->>'description') as description,
         (e->>'quantity')::numeric as quantity, (e->>'unit_price')::numeric as unit_price,
         coalesce((e->>'discount_pct')::numeric, 0) as discount_pct, coalesce((e->>'vat_rate')::numeric, 21) as vat_rate
  from jsonb_array_elements(p->'lines') with ordinality as o(e, ord);
  if exists (select 1 from tmp_sale_lines where coalesce(description, '') = '' or quantity is null or quantity <= 0
             or unit_price is null or unit_price < 0 or discount_pct < 0 or discount_pct > 100 or vat_rate not in (0, 2.5, 5, 10.5, 21, 27)) then
    raise exception 'Hay renglones con datos invalidos (descripcion, cantidad, precio, bonificacion o IVA).';
  end if;

  insert into public.sales(number, sale_date, voucher_type, customer_id, customer_name_text, status, notes, source_system)
  values (nextval('public.sale_number_seq'), coalesce(nullif(p->>'sale_date', '')::date, current_date), 'Venta', v_customer, v_name, 'confirmed',
          nullif(trim(p->>'notes'), ''), 'alpa')
  returning id, number into v_id, v_number;

  insert into public.sale_lines(sale_id, line_no, variant_id, code_text, description, quantity, unit_price, net_total, total)
  select v_id, l.line_no, l.variant_id, pv.code, l.description, l.quantity, l.unit_price,
         round(l.quantity * l.unit_price * (1 - l.discount_pct / 100), 2),
         round(round(l.quantity * l.unit_price * (1 - l.discount_pct / 100), 2) * (1 + l.vat_rate / 100), 2)
  from tmp_sale_lines l left join public.product_variants pv on pv.id = l.variant_id;

  select sum(net_total), sum(total) into v_net, v_total from public.sale_lines where sale_id = v_id;
  update public.sales set net_total = v_net, total = v_total where id = v_id;
  return jsonb_build_object('id', v_id, 'number', v_number);
end $$;
revoke all on function public.create_sale(jsonb) from public, anon;
grant execute on function public.create_sale(jsonb) to authenticated;
