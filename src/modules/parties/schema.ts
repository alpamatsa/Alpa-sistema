import { z } from "zod";

const opt = (max: number) => z.string().trim().max(max).transform((v) => (v === "" ? null : v));
export const partySchema = z.object({
  name: z.string().trim().min(1, "El nombre no puede quedar vacío.").max(200),
  party_type: z.enum(["person", "company"], "Elegí persona o empresa."),
  legal_name: opt(200), dni: opt(20), website: opt(200), notes: opt(2000),
  cuit: z.string().transform((v) => v.replace(/\D/g, "")).refine((v) => v === "" || v.length === 11, "El CUIT tiene que tener 11 números.").transform((v) => (v === "" ? null : v)),
  vat_condition: z.enum(["responsable_inscripto", "monotributo", "exento", "consumidor_final", "no_alcanzado", ""]).transform((v) => (v === "" ? null : v)),
  is_active: z.boolean(),
  c_name: opt(200), c_position: opt(100), c_email: opt(200), c_phone: opt(40), c_mobile: opt(40),
  a_street: opt(200), a_locality: opt(100), a_province: opt(100), a_postal_code: opt(20),
});

