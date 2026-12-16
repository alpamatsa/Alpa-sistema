"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { partySchema } from "./schema";
import { getMyPermissions } from "@/shared/lib/permissions";
import { createClient } from "@/shared/lib/supabase/server";
import type { FormState } from "@/shared/ui/edit-form";

export async function updatePartyAction(kind: "customer" | "supplier", partyId: string, _prev: FormState, fd: FormData): Promise<FormState> {
  const module = kind === "customer" ? "customers" : "suppliers";
  if (!(await getMyPermissions()).has(`${module}.update`)) return { error: "Tu usuario no tiene permiso para editar.", ok: false };
  const g = (k: string) => String(fd.get(k) ?? "");
  const parsed = partySchema.safeParse({
    name: g("name"), party_type: g("party_type"), legal_name: g("legal_name"), dni: g("dni"), website: g("website"), notes: g("notes"),
    cuit: g("cuit"), vat_condition: g("vat_condition"), is_active: fd.get("is_active") === "on",
    c_name: g("c_name"), c_position: g("c_position"), c_email: g("c_email"), c_phone: g("c_phone"), c_mobile: g("c_mobile"),
    a_street: g("a_street"), a_locality: g("a_locality"), a_province: g("a_province"), a_postal_code: g("a_postal_code"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const v = parsed.data;
  const supabase = await createClient();

  const { error: e1 } = await supabase.from("parties").update({
    name: v.name, party_type: v.party_type, legal_name: v.legal_name, dni: v.dni, website: v.website, notes: v.notes,
    cuit: v.cuit, vat_condition: v.vat_condition, is_active: v.is_active,
  }).eq("id", partyId);
  if (e1) return { error: `No se pudo guardar: ${e1.message}`, ok: false };
  const { error: e2 } = await supabase.from(kind === "customer" ? "customer_profiles" : "supplier_profiles").update({ is_active: v.is_active }).eq("party_id", partyId);
  if (e2) return { error: `No se pudo guardar el estado: ${e2.message}`, ok: false };

  // Contacto principal
  const contact = { name: v.c_name ?? v.name, position: v.c_position, email: v.c_email, phone: v.c_phone, mobile: v.c_mobile };
  if (v.c_name || v.c_position || v.c_email || v.c_phone || v.c_mobile) {
    const { data: cur } = await supabase.from("party_contacts").select("id").eq("party_id", partyId).eq("is_primary", true).is("deleted_at", null).limit(1).maybeSingle();
    const r = cur ? await supabase.from("party_contacts").update(contact).eq("id", cur.id)
                  : await supabase.from("party_contacts").insert({ ...contact, party_id: partyId, is_primary: true });
    if (r.error) return { error: `No se pudo guardar el contacto: ${r.error.message}`, ok: false };
  }
  // Domicilio principal
  const addr = { street: v.a_street, locality: v.a_locality, province: v.a_province, postal_code: v.a_postal_code };
  if (v.a_street || v.a_locality || v.a_province || v.a_postal_code) {
    const { data: cur } = await supabase.from("party_addresses").select("id").eq("party_id", partyId).eq("is_primary", true).limit(1).maybeSingle();
    const r = cur ? await supabase.from("party_addresses").update(addr).eq("id", cur.id)
                  : await supabase.from("party_addresses").insert({ ...addr, party_id: partyId, is_primary: true, country: "AR", address_type: "fiscal" });
    if (r.error) return { error: `No se pudo guardar el domicilio: ${r.error.message}`, ok: false };
  }
  revalidatePath(kind === "customer" ? "/clientes" : "/proveedores");
  return { error: null, ok: true };
}

export async function createPartyAction(kind: "customer" | "supplier", _prev: FormState, fd: FormData): Promise<FormState> {
  const module = kind === "customer" ? "customers" : "suppliers";
  if (!(await getMyPermissions()).has(`${module}.create`)) return { error: "Tu usuario no tiene permiso para crear.", ok: false };
  const g = (k: string) => String(fd.get(k) ?? "");
  const parsed = partySchema.safeParse({
    name: g("name"), party_type: g("party_type"), legal_name: g("legal_name"), dni: g("dni"), website: g("website"), notes: g("notes"),
    cuit: g("cuit"), vat_condition: g("vat_condition"), is_active: true,
    c_name: g("c_name"), c_position: g("c_position"), c_email: g("c_email"), c_phone: g("c_phone"), c_mobile: g("c_mobile"),
    a_street: g("a_street"), a_locality: g("a_locality"), a_province: g("a_province"), a_postal_code: g("a_postal_code"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message, ok: false };
  const v = parsed.data;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_party", { p_kind: kind, p: {
    name: v.name, party_type: v.party_type, legal_name: v.legal_name, dni: v.dni, website: v.website, notes: v.notes, cuit: v.cuit, vat_condition: v.vat_condition,
    contact: { name: v.c_name, position: v.c_position, email: v.c_email, phone: v.c_phone, mobile: v.c_mobile },
    address: { street: v.a_street, locality: v.a_locality, province: v.a_province, postal_code: v.a_postal_code },
  } });
  if (error) return { error: error.message, ok: false };
  revalidatePath(kind === "customer" ? "/clientes" : "/proveedores");
  redirect(`/${kind === "customer" ? "clientes" : "proveedores"}/${(data as { id: string }).id}`);
}
