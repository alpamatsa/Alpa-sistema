"use server";

import { revalidatePath } from "next/cache";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import type { FormState } from "@/shared/ui/edit-form";

const NUMERIC = new Set(["minutos_por_carga", "minutos_por_descarga", "velocidad_promedio_kmh", "pedido_chico_kg", "pedido_grande_kg",
  "redondeo_horas", "largo_max_despacho_m", "jornada_max_horas", "max_paradas_viaje", "factor_ruta"]);

export async function saveConfigAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const perms = await getMyPermissions();
  if (!perms.has("logistics.update")) return { error: "Tu usuario no puede modificar la configuración de logística.", ok: false };
  const supabase = await createClient();
  const { data: rows, error: e0 } = await supabase.from("logistics_config").select("key,value");
  if (e0) return { error: e0.message.slice(0, 150), ok: false };
  for (const r of rows ?? []) {
    const key = r.key as string;
    if (!fd.has(`c_${key}`)) continue;
    const raw = String(fd.get(`c_${key}`) ?? "").trim().slice(0, 500);
    if (raw === ((r.value as string | null) ?? "")) continue;
    if (NUMERIC.has(key)) {
      const n = Number(raw.replace(",", "."));
      if (!Number.isFinite(n) || n < 0) return { error: `“${key}” tiene que ser un número mayor o igual a cero.`, ok: false };
    }
    const { error } = await supabase.from("logistics_config").update({ value: raw === "" ? null : NUMERIC.has(key) ? raw.replace(",", ".") : raw }).eq("key", key);
    if (error) return { error: "No se pudo guardar: " + error.message.slice(0, 150), ok: false };
  }
  revalidatePath("/logistica/configuracion");
  return { error: null, ok: true };
}
