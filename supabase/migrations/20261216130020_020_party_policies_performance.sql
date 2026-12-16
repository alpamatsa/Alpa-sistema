-- 020: rendimiento de las politicas de acceso a parties/contactos/domicilios.
-- Antes cada fila llamaba varias veces a private.party_access (que a su vez consulta permisos y perfiles):
-- el listado de clientes tardaba mas que el limite de la base y fallaba. Ahora el permiso se evalua una sola vez
-- por consulta (initplan) y la pertenencia a cliente/proveedor se resuelve con un exists indexado. Misma regla de acceso.
do $$
declare
  t record;
  act text;
  expr text;
begin
  for t in select * from (values ('parties','id'), ('party_contacts','party_id'), ('party_addresses','party_id')) v(tbl, col) loop
    foreach act in array array['read', 'update'] loop
      expr := format($e$
        ((select private.has_permission('customers.%1$s')) and exists (select 1 from public.customer_profiles cp where cp.party_id = %2$s.%3$s))
        or ((select private.has_permission('suppliers.%1$s')) and exists (select 1 from public.supplier_profiles sp where sp.party_id = %2$s.%3$s))
        or (not exists (select 1 from public.customer_profiles cp where cp.party_id = %2$s.%3$s)
            and not exists (select 1 from public.supplier_profiles sp where sp.party_id = %2$s.%3$s)
            and ((select private.has_permission('customers.%1$s')) or (select private.has_permission('suppliers.%1$s'))))
      $e$, act, t.tbl, t.col);
      if act = 'read' then
        execute format('drop policy %I on public.%I', t.tbl || '_select', t.tbl);
        execute format('create policy %I on public.%I for select to authenticated using (%s)', t.tbl || '_select', t.tbl, expr);
      else
        execute format('drop policy %I on public.%I', t.tbl || '_update', t.tbl);
        execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', t.tbl || '_update', t.tbl, expr, expr);
      end if;
    end loop;
  end loop;
end $$;
