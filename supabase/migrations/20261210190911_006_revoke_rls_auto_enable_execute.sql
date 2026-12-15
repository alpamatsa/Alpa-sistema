-- rls_auto_enable() es un event trigger de la plataforma; no debe ser invocable via /rest/v1/rpc
revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
