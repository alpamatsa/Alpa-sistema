import Link from "next/link";
import { notFound } from "next/navigation";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import { ErrorBox, ListHeader } from "@/shared/ui/list-kit";
import { CalculatorForm } from "./calculator-form";
import type { Material } from "@/modules/logistics/calc";

export default async function CalculadoraPage() {
  const perms = await getMyPermissions();
  if (!perms.has("logistics.read")) notFound();
  const supabase = await createClient();
  const { data, error } = await supabase.from("logistics_materials").select("*").eq("is_active", true).order("category", { nullsFirst: false }).order("name");
  const materials = (data ?? []).map((m) => ({
    id: m.id as string, name: m.name as string, category: (m.category as string | null) ?? null,
    contagram_unit: (m.contagram_unit as string | null) ?? null, piece: (m.piece as string | null) ?? null,
    length_m: m.length_m === null ? null : Number(m.length_m), pieces_per_m2: m.pieces_per_m2 === null ? null : Number(m.pieces_per_m2),
    pieces_per_box: m.pieces_per_box === null ? null : Number(m.pieces_per_box), m2_per_box: m.m2_per_box === null ? null : Number(m.m2_per_box),
    weight_kg: m.weight_kg === null ? null : Number(m.weight_kg), weight_basis: (m.weight_basis as string | null) ?? null,
    status: (m.status as string | null) ?? null, notes: (m.notes as string | null) ?? null,
  })) as (Material & { category: string | null })[];
  return (
    <div className="space-y-5">
      <header><Link href="/logistica" className="text-sm text-muted hover:underline">Logística</Link></header>
      <ListHeader title="Calculadora de envío" total={null}
        subtitle="Elegí los materiales y las cantidades (en la unidad de venta) y te dice cuántas piezas o cajas son, el largo y el peso total. Siempre redondea hacia arriba y no estima lo que falta." />
      {error ? <ErrorBox message={error.message} /> : <CalculatorForm materials={materials} />}
    </div>
  );
}
