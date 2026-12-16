create table private.api_tokens (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  token_hash text not null unique,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);

create sequence public.shipment_trip_seq start 1;

create table public.shipment_trips (
  id uuid primary key default gen_random_uuid(),
  number bigint not null unique default nextval('public.shipment_trip_seq'),
  legacy_id text unique,
  plan_id uuid references public.shipment_plans(id) on delete restrict,
  trip_date date,
  origin_address_id uuid references public.logistics_addresses(id) on delete restrict,
  carrier_id uuid references public.carriers(id) on delete restrict,
  carrier_name text,
  status text not null default 'APROBADO' check (status in ('APROBADO','ENVIADO','COMPLETADO','CANCELADO')),
  total_weight_kg numeric(12,2),
  est_cost numeric(14,2),
  final_cost numeric(14,2),
  est_km numeric(10,1),
  est_hours numeric(6,2),
  real_hours numeric(6,2),
  notes text,
  approved_at timestamptz,
  source text not null default 'apps_script',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index shipment_trips_date_idx on public.shipment_trips(trip_date desc);

create table public.shipment_trip_stops (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references public.shipment_trips(id) on delete cascade,
  stop_order integer not null,
  order_id uuid references public.shipment_orders(id) on delete set null,
  customer_text text,
  address_text text,
  remito_text text,
  charged_amount numeric(14,2),
  notes text,
  created_at timestamptz not null default now()
);
create index shipment_trip_stops_trip_idx on public.shipment_trip_stops(trip_id, stop_order);

alter table public.shipment_trips enable row level security;
alter table public.shipment_trip_stops enable row level security;
create policy shipment_trips_read on public.shipment_trips for select to authenticated using ((select private.has_permission('logistics.read')));
create policy shipment_trip_stops_read on public.shipment_trip_stops for select to authenticated using ((select private.has_permission('logistics.read')));
create trigger shipment_trips_set_updated_at before update on public.shipment_trips for each row execute function private.set_updated_at();
select private.enable_audit('public.shipment_trips');
select private.enable_audit('public.shipment_trip_stops');

create view public.v_shipment_trips with (security_invoker = true) as
select t.*, coalesce(t.final_cost, t.est_cost) as cost_used,
       s.stops, s.charged_total,
       case when s.charged_total is not null and coalesce(t.final_cost, t.est_cost) is not null then s.charged_total - coalesce(t.final_cost, t.est_cost) end as result
from public.shipment_trips t
left join lateral (
  select count(*) as stops,
         case when count(*) > 0 and bool_and(x.charged_amount is not null) then sum(x.charged_amount) end as charged_total
  from public.shipment_trip_stops x where x.trip_id = t.id
) s on true;
revoke all on public.v_shipment_trips from anon;

create or replace function private.check_api_token(p_token text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if p_token is null or length(p_token) < 32 then return false; end if;
  select id into v_id from private.api_tokens
   where token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex') and revoked_at is null;
  if v_id is null then return false; end if;
  update private.api_tokens set last_used_at = now() where id = v_id;
  return true;
end $$;

create or replace function public.create_api_token(p_name text) returns text
language plpgsql security definer set search_path = '' as $$
declare v_token text;
begin
  if not private.is_superuser() then raise exception 'Solo el administrador general puede generar códigos de conexión.'; end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'Poné un nombre para el código.'; end if;
  v_token := 'alpa_' || replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into private.api_tokens(name, token_hash) values (trim(p_name), encode(sha256(convert_to(v_token, 'UTF8')), 'hex'));
  return v_token;
end $$;

create or replace function public.list_api_tokens() returns table(id uuid, name text, created_at timestamptz, last_used_at timestamptz, revoked_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_superuser() then raise exception 'Sin permiso.'; end if;
  return query select t.id, t.name, t.created_at, t.last_used_at, t.revoked_at from private.api_tokens t order by t.created_at desc;
end $$;

create or replace function public.revoke_api_token(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_superuser() then raise exception 'Sin permiso.'; end if;
  update private.api_tokens set revoked_at = now() where id = p_id and revoked_at is null;
end $$;

create or replace function public.logi_api_plans(p_token text, p_plan_number bigint default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v jsonb;
begin
  if not private.check_api_token(p_token) then raise exception 'Código de conexión inválido.'; end if;
  if p_plan_number is null then
    select coalesce(jsonb_agg(jsonb_build_object('numero', p.number, 'nombre', p.name, 'estado', p.status, 'fecha_envio', p.ship_date,
      'pedidos', (select count(*) from public.shipment_orders o where o.plan_id = p.id and o.status <> 'CANCELADO')) order by p.number desc), '[]'::jsonb)
      into v from public.shipment_plans p where p.deleted_at is null and p.status in ('EN_CARGA','CONFIRMADA','PLANIFICADA');
    return v;
  end if;
  select jsonb_build_object('numero', p.number, 'nombre', p.name, 'estado', p.status, 'fecha_envio', p.ship_date,
    'pedidos', coalesce((select jsonb_agg(jsonb_build_object(
        'numero', o.number, 'venta', s.number, 'cliente', o.customer_name, 'direccion', o.delivery_address, 'maps_url', o.maps_url,
        'telefono', o.contact_phone, 'notas', o.notes, 'peso_total_kg', o.total_weight_kg, 'largo_max_m', o.max_length_m,
        'items', coalesce((select jsonb_agg(jsonb_build_object('linea', i.line_no, 'codigo', i.code_text, 'descripcion', i.description,
            'cantidad_vendida', i.qty_sold, 'unidad_vendida', i.unit_sold, 'material', i.material_id, 'cantidad_logistica', i.piece_qty,
            'unidad_logistica', i.logistic_unit, 'metros', i.meters, 'largo_pieza_m', i.piece_length_m, 'peso_kg', i.weight_kg,
            'advertencias', to_jsonb(i.warnings)) order by i.line_no) from public.shipment_order_items i where i.order_id = o.id), '[]'::jsonb)
      ) order by o.number)
      from public.shipment_orders o left join public.sales s on s.id = o.sale_id where o.plan_id = p.id and o.status <> 'CANCELADO'), '[]'::jsonb))
    into v from public.shipment_plans p where p.number = p_plan_number and p.deleted_at is null;
  if v is null then raise exception 'No existe la planificación %.', p_plan_number; end if;
  return v;
end $$;

create or replace function public.logi_api_push_trip(p_token text, p_trip jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_legacy text := nullif(trim(p_trip->>'id'), '');
  v_status text := coalesce(nullif(p_trip->>'estado', ''), 'APROBADO');
  v_plan uuid; v_carrier uuid; v_origin uuid; v_trip uuid; s jsonb; v_ord uuid; v_n integer := 0;
  v_order_status text;
begin
  if not private.check_api_token(p_token) then raise exception 'Código de conexión inválido.'; end if;
  if v_legacy is null then raise exception 'Falta el id del viaje.'; end if;
  if v_status not in ('APROBADO','ENVIADO','COMPLETADO','CANCELADO') then raise exception 'Estado de viaje inválido: %.', v_status; end if;
  select id into v_plan from public.shipment_plans where number = nullif(p_trip->>'planificacion_numero', '')::bigint and deleted_at is null;
  select id into v_carrier from public.carriers where legacy_id = nullif(p_trip->>'id_fletero', '');
  select id into v_origin from public.logistics_addresses where legacy_id = nullif(p_trip->>'id_origen', '');
  insert into public.shipment_trips(legacy_id, plan_id, trip_date, origin_address_id, carrier_id, carrier_name, status, total_weight_kg, est_cost, final_cost,
      est_km, est_hours, real_hours, notes, approved_at, source)
  values (v_legacy, v_plan, nullif(p_trip->>'fecha', '')::date, v_origin, v_carrier, nullif(p_trip->>'fletero', ''), v_status,
      nullif(p_trip->>'peso_total_kg', '')::numeric, nullif(p_trip->>'costo_estimado', '')::numeric, nullif(p_trip->>'costo_final', '')::numeric,
      nullif(p_trip->>'km_estimados', '')::numeric, nullif(p_trip->>'horas_estimadas', '')::numeric, nullif(p_trip->>'horas_reales', '')::numeric,
      nullif(p_trip->>'observaciones', ''), nullif(p_trip->>'aprobado_en', '')::timestamptz, 'apps_script')
  on conflict (legacy_id) do update set plan_id = excluded.plan_id, trip_date = excluded.trip_date, origin_address_id = excluded.origin_address_id,
      carrier_id = excluded.carrier_id, carrier_name = excluded.carrier_name, status = excluded.status, total_weight_kg = excluded.total_weight_kg,
      est_cost = excluded.est_cost, final_cost = excluded.final_cost, est_km = excluded.est_km, est_hours = excluded.est_hours,
      real_hours = excluded.real_hours, notes = excluded.notes, approved_at = excluded.approved_at
  returning id into v_trip;
  delete from public.shipment_trip_stops where trip_id = v_trip;
  v_order_status := case v_status when 'APROBADO' then 'PLANIFICADO' when 'ENVIADO' then 'ENVIADO' when 'COMPLETADO' then 'ENTREGADO' else 'PENDIENTE' end;
  for s in select * from jsonb_array_elements(coalesce(p_trip->'paradas', '[]'::jsonb)) loop
    v_n := v_n + 1;
    select id into v_ord from public.shipment_orders where number = nullif(s->>'pedido_numero', '')::bigint;
    insert into public.shipment_trip_stops(trip_id, stop_order, order_id, customer_text, address_text, remito_text, charged_amount, notes)
    values (v_trip, coalesce(nullif(s->>'orden', '')::integer, v_n), v_ord, nullif(s->>'cliente', ''), nullif(s->>'direccion', ''),
            nullif(s->>'remito', ''), nullif(s->>'envio_cobrado', '')::numeric, nullif(s->>'observaciones', ''));
    if v_ord is not null then update public.shipment_orders set status = v_order_status where id = v_ord and status <> 'CANCELADO'; end if;
  end loop;
  if v_plan is not null and v_status <> 'CANCELADO' then
    update public.shipment_plans set status = 'APROBADA' where id = v_plan and status in ('EN_CARGA','CONFIRMADA','PLANIFICADA');
  end if;
  return jsonb_build_object('ok', true, 'viaje', v_legacy, 'paradas', v_n);
end $$;

revoke all on function private.check_api_token(text) from public, anon, authenticated;
revoke all on function public.create_api_token(text) from public, anon;
revoke all on function public.list_api_tokens() from public, anon;
revoke all on function public.revoke_api_token(uuid) from public, anon;
revoke all on function public.logi_api_plans(text, bigint) from public;
revoke all on function public.logi_api_push_trip(text, jsonb) from public;
grant execute on function public.create_api_token(text) to authenticated;
grant execute on function public.list_api_tokens() to authenticated;
grant execute on function public.revoke_api_token(uuid) to authenticated;
grant execute on function public.logi_api_plans(text, bigint) to anon, authenticated;
grant execute on function public.logi_api_push_trip(text, jsonb) to anon, authenticated;
