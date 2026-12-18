create table public.product_presentations (
  id          uuid primary key default gen_random_uuid(),
  product_id  uuid not null references public.products(id) on delete restrict,
  name        text not null,
  unit_id     uuid not null references public.units(id),
  factor      numeric(18,6) not null check (factor > 0),
  confirmed   boolean not null default false,
  notes       text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (product_id, name)
);
create index product_presentations_product_idx on public.product_presentations (product_id);
create trigger product_presentations_set_updated_at before update on public.product_presentations for each row execute function private.set_updated_at();
alter table public.product_presentations enable row level security;
create policy product_presentations_select on public.product_presentations for select to authenticated
  using ((select private.has_permission('products.read')) or (select private.has_permission('stock.read')));
create policy product_presentations_insert on public.product_presentations for insert to authenticated with check ((select private.has_permission('products.create')));
create policy product_presentations_update on public.product_presentations for update to authenticated
  using ((select private.has_permission('products.update'))) with check ((select private.has_permission('products.update')));
select private.enable_audit('public.product_presentations');

alter table public.stock_movements
  add column presentation_id  uuid references public.product_presentations(id),
  add column presentation_qty numeric(18,4);

update public.logistics_materials set width_m = 0.135 where id = 'DECK-MX';
update public.logistics_materials set width_m = 0.147 where id = 'DECK-KM';

with m as (
  select lm.*, trim(c) code from public.logistics_materials lm, unnest(string_to_array(coalesce(lm.contagram_codes,''), '|')) c
  where lm.piece in ('tabla','barra') and trim(c) <> ''
), mp as (
  select distinct m.id mat, m.presentation, m.piece, m.length_m, m.pieces_per_m2, m.pieces_per_box, m.m2_per_box, m.status, m.name mname, p.id product_id, p.name pname
  from m join public.product_variants v on v.code = m.code join public.products p on p.id = v.product_id
), rows_ as (
  select product_id, 'Tabla'::text name, 'tabla'::text u, round(1 / pieces_per_m2, 6) factor, (mat <> 'DECK-STA') confirmed,
         case when mat = 'DECK-STA' then 'Piezas por m2 copiadas de KM; a confirmar' else 'Según el ancho real de la tabla' end notes
  from mp where pieces_per_m2 is not null
  union all
  select product_id, 'Caja', 'caja', m2_per_box, false, 'm2 por caja según la hoja de materiales; a validar' from mp where m2_per_box is not null
  union all
  select product_id, 'Tabla', 'tabla', round(m2_per_box / pieces_per_box, 6), false, 'm2 por caja / tablas por caja; a validar' from mp where m2_per_box is not null and pieces_per_box is not null
  union all
  select product_id, 'Barra ' || trim(trailing ',' from replace(trim(trailing '0' from length_m::text), '.', ',')) || ' m', 'barra', length_m, (status = 'OK'), 'Largo según la hoja de materiales' from mp where piece = 'barra' and length_m is not null
)
insert into public.product_presentations (product_id, name, unit_id, factor, confirmed, notes)
select distinct on (r.product_id, r.name) r.product_id, r.name, u.id, r.factor, r.confirmed, r.notes
from rows_ r join public.units u on u.code = r.u
order by r.product_id, r.name, r.confirmed desc
on conflict (product_id, name) do nothing;
