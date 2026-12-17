import { notFound } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox } from "@/shared/ui/list-kit";
import { CalculatorForm, type CalcMaterial } from "./calculator-form";

const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export default async function CalculadoraPage() {
  const perms = await getMyPermissions();
  if (!perms.has("logistics.read")) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.from("logistics_materials").select("*").eq("is_active", true).order("category", { nullsFirst: false }).order("name");
  const materials: CalcMaterial[] = (data ?? []).map((m) => ({
    id: m.id as string, categoria: (m.category as string | null) ?? null, material: m.name as string,
    alias_contagram: (m.contagram_alias as string | null) ?? null, presentacion: (m.presentation as string | null) ?? null,
    unidad_contagram: (m.contagram_unit as string | null) ?? null, pieza: (m.piece as string | null) ?? null,
    largo_m: num(m.length_m), ancho_m: num(m.width_m), piezas_por_m2: num(m.pieces_per_m2), piezas_por_caja: num(m.pieces_per_box),
    m2_por_caja: num(m.m2_per_box), peso_kg: num(m.weight_kg), peso_base: (m.weight_basis as string | null) ?? null,
    dato_original: (m.original_data as string | null) ?? null, observaciones: (m.notes as string | null) ?? null, estado: (m.status as string | null) ?? "OK",
  }));
  return (
    <div className="space-y-5">
      <h1 className="text-[1.75rem] font-semibold leading-tight tracking-tight">Calculadora<span className="ml-3 align-middle text-base font-medium text-brand-fg">Calculadora de materiales</span></h1>
      {error ? <ErrorBox message={error.message} /> : <CalculatorForm materials={materials} />}
    </div>
  );
}
