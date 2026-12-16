import { cache } from "react";
import { createClient } from "@/shared/lib/supabase/server";

/** Permisos efectivos del usuario actual (funcion SQL my_permissions, respeta RLS). */
export const getMyPermissions = cache(async (): Promise<Set<string>> => {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("my_permissions");
  if (error) throw new Error(`No se pudieron leer los permisos: ${error.message}`);
  return new Set((data ?? []) as string[]);
});
