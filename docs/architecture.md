# Arquitectura

## Capas (por modulo)

```
src/
  app/                 Paginas y rutas. Delgadas: validan y delegan. (/api/v1 se agrega en la Etapa 7)
  modules/<modulo>/    components/ services/ repositories/ schemas/ types/
  shared/lib/          Supabase, permisos, env.   shared/ui/  Sistema de diseño
```

Reglas:
- Los componentes **no** consultan la base. Todo pasa por `services` (reglas de negocio) y `repositories` (queries).
- Validacion de entradas con Zod en `schemas/`.
- La `service_role` solo existe en codigo de servidor.
- Los permisos se aplican en tres niveles: UI (oculta), servicios (valida) y base de datos (RLS, la garantia real).

## Base de datos (proyecto Supabase "Sistema Alpa", sa-east-1)

Migraciones aplicadas hasta ahora (001-006): extensiones y utilidades, roles y permisos con RLS, auditoria inmutable,
infraestructura de importacion con referencias externas, API keys y acciones pendientes de confirmacion.

- Permisos con formato `modulo.accion`; la UI los lee con `rpc('my_permissions')`.
- El rol superusuario (Administracion general) accede a todo, incluidos permisos futuros.
- Auditoria automatica de cambios: tabla `audit_log`, de solo lectura.
- Idempotencia de importaciones: `external_refs` (unica por sistema + tipo + id externo) y hash por archivo y fila.

## Diseño

Tokens de marca en `src/app/globals.css` (canales RGB para opacidad), mapeados en `tailwind.config.ts`.
Paleta oficial: Dark Azure `#00638E`, Light Azure `#BFD8E3`, Onyx `#000000` / `#141414`, Charcoal `#2B2B2B`, Paper White `#FFFFFF`.
El gradiente de marca se reserva para detalles puntuales (login, acento del logo).
