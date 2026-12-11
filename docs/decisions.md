# Decisiones

## Tomadas
- Empresa unica, sin multi-tenant.
- Next.js + Supabase + GitHub + Vercel (propuesta; Cloudflare requeriria un adaptador).
- Region de la base: sa-east-1 (Sao Paulo).
- Dinero en `numeric`; cada operacion guarda moneda y tipo de cambio original.

## Pendientes de validacion
1. `stock.adjust` y `purchases.confirm` solo para Administracion general hasta definir el flujo de confirmacion.
2. Administracion no tiene permisos de importacion; Seguridad e higiene solo para Administracion general.
3. Permisos iniciales de cada rol: propuesta editable.
4. Webhooks de la API: falta definir donde guardar los secretos de firma.
5. Tipo de cambio: carga manual con fuente registrada.
6. Credito fiscal computable: configurable por factura, sin automatizar; validar con el contador.
7. Desactivar el registro publico en Supabase (Authentication -> Providers -> Email).
