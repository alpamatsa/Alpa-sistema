-- 026: gastos. Categorias, medios de pago y gastos; los sueldos se ven solo con expenses.read_payroll.
insert into public.permissions(code, module, action, description) values
  ('expenses.read', 'expenses', 'read', 'Ver gastos'),
  ('expenses.create', 'expenses', 'create', 'Cargar gastos'),
  ('expenses.update', 'expenses', 'update', 'Editar gastos'),
  ('expenses.delete', 'expenses', 'delete', 'Dar de baja gastos'),
  ('expenses.read_payroll', 'expenses', 'read_payroll', 'Ver gastos de sueldos y empleados')
on conflict (code) do nothing;
insert into public.role_permissions(role_id, permission_id)
select r.id, p.id from public.roles r join public.permissions p on p.code in ('expenses.read', 'expenses.create', 'expenses.update', 'expenses.delete')
where r.code = 'administracion' on conflict do nothing;

create table public.expense_categories (
  id           uuid primary key default gen_random_uuid(),
  name         text not null unique check (btrim(name) <> ''),
  is_sensitive boolean not null default false,
  is_active    boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create table public.payment_methods (
  id         uuid primary key default gen_random_uuid(),
  name       text not null unique check (btrim(name) <> ''),
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.expenses (
  id              uuid primary key default gen_random_uuid(),
  number          bigint,                       -- Id de Contagram (hay un Id repetido: 5059)
  expense_date    date not null,
  status          text not null default 'paid' check (status in ('paid', 'pending')),
  category_id     uuid not null references public.expense_categories(id) on delete restrict,
  subcategory     text,
  description     text,
  payment_method_id uuid references public.payment_methods(id) on delete restrict,
  amount          numeric(18,2) not null,
  currency_code   text not null default 'ARS',
  currency_confirmed boolean not null default false,
  is_sensitive    boolean not null default false,
  source_system   text,
  created_by      uuid,
  deleted_at      timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create index expenses_date_idx on public.expenses(expense_date desc);
create index expenses_category_idx on public.expenses(category_id);
create index expenses_method_idx on public.expenses(payment_method_id);
create index expenses_number_idx on public.expenses(number);

create function private.expenses_set_sensitive() returns trigger language plpgsql set search_path = '' as $$
begin
  select c.is_sensitive into new.is_sensitive from public.expense_categories c where c.id = new.category_id;
  return new;
end $$;
create trigger expenses_set_sensitive before insert or update of category_id on public.expenses for each row execute function private.expenses_set_sensitive();
create trigger expenses_set_updated_at before update on public.expenses for each row execute function private.set_updated_at();
create trigger expense_categories_set_updated_at before update on public.expense_categories for each row execute function private.set_updated_at();
create trigger payment_methods_set_updated_at before update on public.payment_methods for each row execute function private.set_updated_at();

alter table public.expense_categories enable row level security;
alter table public.payment_methods enable row level security;
alter table public.expenses enable row level security;
create policy expense_categories_read on public.expense_categories for select to authenticated using ((select private.has_permission('expenses.read')));
create policy expense_categories_write on public.expense_categories for all to authenticated using ((select private.has_permission('expenses.update'))) with check ((select private.has_permission('expenses.update')));
create policy payment_methods_read on public.payment_methods for select to authenticated using ((select private.has_permission('expenses.read')));
create policy payment_methods_write on public.payment_methods for all to authenticated using ((select private.has_permission('expenses.update'))) with check ((select private.has_permission('expenses.update')));
create policy expenses_select on public.expenses for select to authenticated
  using ((select private.has_permission('expenses.read')) and (not is_sensitive or (select private.has_permission('expenses.read_payroll'))));
create policy expenses_insert on public.expenses for insert to authenticated
  with check ((select private.has_permission('expenses.create')) and (not is_sensitive or (select private.has_permission('expenses.read_payroll'))));
create policy expenses_update on public.expenses for update to authenticated
  using ((select private.has_permission('expenses.update')) and (not is_sensitive or (select private.has_permission('expenses.read_payroll'))))
  with check ((select private.has_permission('expenses.update')) and (not is_sensitive or (select private.has_permission('expenses.read_payroll'))));

select private.enable_audit('public.expenses');
select private.enable_audit('public.expense_categories');
select private.enable_audit('public.payment_methods');

create view public.v_expense_list with (security_invoker = true) as
select e.id, e.number, e.expense_date, e.status, e.category_id, c.name as category_name, e.subcategory, e.description,
       e.payment_method_id, m.name as payment_method_name, e.amount, e.currency_code, e.currency_confirmed, e.is_sensitive, e.created_at
from public.expenses e
join public.expense_categories c on c.id = e.category_id
left join public.payment_methods m on m.id = e.payment_method_id
where e.deleted_at is null;
revoke all on public.v_expense_list from anon;
grant select on public.v_expense_list to authenticated;
