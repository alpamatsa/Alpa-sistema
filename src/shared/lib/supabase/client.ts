import { createBrowserClient } from "@supabase/ssr";

/** Cliente de Supabase para el navegador (solo para recuperar o cambiar la contraseña). Usa la clave pública. */
export const createBrowserSupabase = () =>
  createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
