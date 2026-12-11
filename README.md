# ALPA Sistema

ERP propio de ALPA MAT SA. Next.js 15 · React 19 · TypeScript · Tailwind · Supabase (PostgreSQL, Auth, RLS, Storage).

## Puesta en marcha

```bash
npm install
cp .env.example .env.local   # ya incluye la URL y la clave publishable del proyecto "Sistema Alpa"
npm run dev                  # http://localhost:3000
npm run typecheck
```

Para iniciar sesion hace falta un usuario en Supabase (Authentication -> Users) con un rol asignado.

## Despliegue (Vercel)

Importar este repo en Vercel y cargar las variables de `.env.example`. La `SUPABASE_SERVICE_ROLE_KEY`, cuando se necesite (API v1, importaciones), va **solo** como variable de entorno de servidor en Vercel; nunca en el repo ni con prefijo `NEXT_PUBLIC_`.

## Documentacion

- `docs/architecture.md`: estructura, reglas de capas y base de datos.
- `docs/decisions.md`: decisiones tomadas y pendientes de validacion.
