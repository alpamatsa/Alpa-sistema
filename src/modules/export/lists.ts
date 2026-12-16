import { applyPartyFilters, readPartyFilters } from "@/shared/lib/party-list";
import { cleanQuery } from "@/shared/ui/list-kit";

export type SP = Record<string, string | string[] | undefined>;
export type ColType = "text" | "date" | "money" | "num" | "bool" | "list";
export type ExportCol = { key: string; header: string; type?: ColType; map?: Record<string, string> };
export type ListDef = {
  title: string; perm: string; view: string; order: [string, boolean][];
  /** columna de fecha sobre la que se aplica "desde / hasta" del exportador */
  dateCol: string; dateLabel: string;
  filter: (q: any, sp: SP) => any; // eslint-disable-line @typescript-eslint/no-explicit-any
  cols: ExportCol[];
};

const s = (sp: SP, k: string) => cleanQuery(sp[k]);
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v);
const T = (key: string, header: string, type?: ColType, map?: Record<string, string>): ExportCol => ({ key, header, type, map });

const IVA = { responsable_inscripto: "Responsable Inscripto", monotributo: "Monotributo", exento: "Exento", consumidor_final: "Consumidor Final", no_alcanzado: "No alcanzado" };
const QSTATUS = { draft: "Borrador", sent: "Enviado", pending: "Pendiente", accepted: "Aceptado", converted: "Venta", rejected: "Rechazado", expired: "Vencido", unknown: "Sin estado" };
const PSTATUS = { active: "Activo", inactive: "Inactivo", review: "Por revisar" };

const partyCols = (kind: "customer" | "supplier"): ExportCol[] => [
  T(kind === "customer" ? "customer_code" : "supplier_code", "Código"), T("name", "Nombre"), T("cuit", "CUIT"), T("vat_condition", "Condición de IVA", "text", IVA),
  ...(kind === "supplier" ? [T("rubros", "Rubros", "list"), T("category_name", "Categoría")] : []),
  T("contact_name", "Contacto principal"), T("contact_position", "Cargo"), T("contact_email", "Email"), T("contact_phone", "Teléfono"), T("contact_mobile", "Celular"),
  T("street", "Domicilio"), T("locality", "Localidad"), T("province", "Provincia"), T("postal_code", "Código postal"), T("legal_name", "Razón social"), T("dni", "DNI"), T("website", "Sitio web"),
  kind === "customer" ? T("payment_terms_days", "Plazo de pago (días)", "num") : T("payment_terms", "Plazo de pago"),
  T("party_notes", "Notas"), T("missing", "A confirmar", "list"), T("is_active", "Activo", "bool"), T("created_at", "Fecha de alta", "date"),
];
const partyDef = (kind: "customer" | "supplier"): ListDef => ({
  title: kind === "customer" ? "Clientes" : "Proveedores", perm: kind === "customer" ? "customers.read" : "suppliers.read", view: "v_party_list", order: [["name", true], ["party_id", true]],
  dateCol: "created_at", dateLabel: "Fecha de alta",
  filter: (q, sp) => applyPartyFilters(q.eq(kind === "customer" ? "is_customer" : "is_supplier", true), kind, readPartyFilters(sp)),
  cols: partyCols(kind),
});

export const LISTS: Record<string, ListDef> = {
  clientes: partyDef("customer"),
  proveedores: partyDef("supplier"),
  productos: {
    title: "Productos", perm: "products.read", view: "v_product_list", order: [["code", true]], dateCol: "created_at", dateLabel: "Fecha de alta",
    filter: (q, sp) => {
      const f = (k: string) => s(sp, k);
      if (f("q")) q = q.or(`name.ilike.%${f("q")}%,code.ilike.%${f("q")}%,product_name.ilike.%${f("q")}%,supplier_sku.ilike.%${f("q")}%,barcode.ilike.%${f("q")}%`);
      if (f("codigo")) q = q.ilike("code", `%${f("codigo")}%`);
      if (f("estado") in PSTATUS) q = q.eq("status", f("estado"));
      if (f("tipo") === "product" || f("tipo") === "service") q = q.eq("kind", f("tipo"));
      if (f("prov")) q = q.ilike("supplier_name", `%${f("prov")}%`);
      if (f("cat")) q = q.eq("category_name", f("cat"));
      if (f("marca")) q = q.eq("brand_name", f("marca"));
      if (f("falta") === "any") q = q.not("missing", "eq", "{}");
      else if (f("falta")) q = q.contains("missing", [f("falta")]);
      return q;
    },
    cols: [T("code", "Código"), T("name", "Nombre"), T("status", "Estado", "text", PSTATUS), T("kind", "Tipo", "text", { product: "Producto", service: "Servicio" }), T("supplier_name", "Proveedor"),
      T("category_name", "Categoría"), T("brand_name", "Marca"), T("product_code", "Código de producto base"), T("product_name", "Producto base"), T("color", "Color"), T("quality", "Calidad"), T("finish", "Terminación"),
      T("length_mm", "Largo (mm)", "num"), T("width_mm", "Ancho (mm)", "num"), T("thickness_mm", "Espesor (mm)", "num"), T("weight_kg", "Peso (kg)", "num"), T("weight_basis", "Peso por"),
      T("pieces_per_m2", "Piezas por m²", "num"), T("pieces_per_box", "Piezas por caja", "num"), T("m2_per_box", "m² por caja", "num"),
      T("stock_unit", "Unidad de stock"), T("sale_unit", "Unidad de venta"), T("purchase_unit", "Unidad de compra"), T("vat_sale_rate", "IVA venta (%)", "num"), T("vat_purchase_rate", "IVA compra (%)", "num"),
      T("supplier_sku", "Código del proveedor"), T("barcode", "Código de barras"), T("description", "Descripción"), T("missing", "A confirmar", "list"), T("created_at", "Fecha de alta", "date")],
  },
  presupuestos: {
    title: "Presupuestos", perm: "quotes.read", view: "v_quote_list", order: [["number", false]], dateCol: "issue_date", dateLabel: "Fecha de emisión",
    filter: (q, sp) => {
      const f = (k: string) => s(sp, k);
      if (f("q")) q = q.or(`customer_name.ilike.%${f("q")}%,customer_note.ilike.%${f("q")}%,internal_note.ilike.%${f("q")}%`);
      if (/^\d+$/.test(f("num"))) q = q.eq("number", Number(f("num")));
      if (f("cli")) q = q.ilike("customer_name", `%${f("cli")}%`);
      if (f("cat")) q = q.eq("category_text", f("cat"));
      if (f("estado")) q = q.eq("status", f("estado"));
      if (f("usuario")) q = q.eq("created_by_text", f("usuario"));
      if (f("vend")) q = q.ilike("salesperson_text", `%${f("vend")}%`);
      if (f("etq")) q = q.ilike("tags_text", `%${f("etq")}%`);
      if (f("nota")) q = q.or(`customer_note.ilike.%${f("nota")}%,internal_note.ilike.%${f("nota")}%`);
      if (f("vinc") === "si") q = q.not("customer_id", "is", null);
      if (f("vinc") === "no") q = q.is("customer_id", null);
      if (isDate(f("emd"))) q = q.gte("issue_date", f("emd"));
      if (isDate(f("emh"))) q = q.lte("issue_date", f("emh"));
      if (isDate(f("vd"))) q = q.gte("valid_until", f("vd"));
      if (isDate(f("vh"))) q = q.lte("valid_until", f("vh"));
      return q;
    },
    cols: [T("number", "Número", "num"), T("issue_date", "Fecha de emisión", "date"), T("valid_until", "Vencimiento", "date"), T("status", "Estado", "text", QSTATUS), T("customer_name", "Cliente"), T("customer_code", "Código de cliente"),
      T("customer_tax_id_text", "CUIT/DNI"), T("category_text", "Categoría"), T("salesperson_text", "Vendedor"), T("currency_code", "Moneda"), T("subtotal_net", "Importe neto", "money"),
      T("vat_21", "IVA 21%", "money"), T("vat_10_5", "IVA 10,5%", "money"), T("vat_27", "IVA 27%", "money"), T("vat_5", "IVA 5%", "money"), T("vat_2_5", "IVA 2,5%", "money"), T("total", "Total", "money"),
      T("payment_terms_text", "Formas de pago"), T("shipping_terms_text", "Envío"), T("tags_text", "Etiquetas"), T("customer_note", "Nota para el cliente"), T("internal_note", "Nota interna"),
      T("address_text", "Domicilio"), T("locality_text", "Localidad"), T("province_text", "Provincia"), T("phone_text", "Teléfono"), T("email_text", "Email"), T("created_by_text", "Usuario")],
  },
  ventas: {
    title: "Ventas", perm: "sales.read", view: "v_sale_list", order: [["sale_date", false], ["number", false]], dateCol: "sale_date", dateLabel: "Fecha de la venta",
    filter: (q, sp) => {
      const f = (k: string) => s(sp, k);
      if (f("q")) q = q.ilike("customer_name", `%${f("q")}%`);
      if (/^\d+$/.test(f("num"))) q = q.eq("number", Number(f("num")));
      if (f("cli")) q = q.ilike("customer_name", `%${f("cli")}%`);
      if (f("vinc") === "si") q = q.not("customer_id", "is", null);
      if (f("vinc") === "no") q = q.is("customer_id", null);
      if (isDate(f("fd"))) q = q.gte("sale_date", f("fd"));
      if (isDate(f("fh"))) q = q.lte("sale_date", f("fh"));
      return q;
    },
    cols: [T("number", "N° de venta", "num"), T("sale_date", "Fecha", "date"), T("voucher_type", "Comprobante"), T("customer_name", "Cliente"), T("customer_code", "Código de cliente"),
      T("status", "Estado", "text", { confirmed: "Confirmada", draft: "Borrador", cancelled: "Anulada" }), T("currency_code", "Moneda"), T("line_count", "Renglones", "num"), T("net_total", "Neto", "money"), T("total", "Total con IVA", "money")],
  },
  compras: {
    title: "Compras", perm: "purchases.read", view: "v_purchase_document_list", order: [["issue_date", false], ["id", true]], dateCol: "issue_date", dateLabel: "Fecha de emisión",
    filter: (q, sp) => {
      const f = (k: string) => s(sp, k);
      if (f("q")) q = q.or(`supplier_name.ilike.%${f("q")}%,products_text.ilike.%${f("q")}%,doc_number.ilike.%${f("q")}%`);
      if (f("id")) q = q.ilike("code", `%${f("id")}%`);
      if (f("prov")) q = q.ilike("supplier_name", `%${f("prov")}%`);
      if (f("cat")) q = q.eq("category_name", f("cat"));
      if (f("tipo")) q = q.eq("is_fiscal", f("tipo") === "fiscal");
      if (f("nro")) q = q.or(`doc_number.ilike.%${f("nro")}%,invoice_type.ilike.%${f("nro")}%,point_of_sale.ilike.%${f("nro")}%`);
      if (f("estado")) q = q.eq("legacy_status", f("estado"));
      if (f("medio")) q = q.ilike("payment_method_text", `%${f("medio")}%`);
      if (f("usuario")) q = q.eq("created_by_text", f("usuario"));
      if (f("nota")) q = q.ilike("internal_note", `%${f("nota")}%`);
      if (isDate(f("emd"))) q = q.gte("issue_date", f("emd"));
      if (isDate(f("emh"))) q = q.lte("issue_date", f("emh"));
      if (isDate(f("vd"))) q = q.gte("due_date", f("vd"));
      if (isDate(f("vh"))) q = q.lte("due_date", f("vh"));
      return q;
    },
    cols: [T("code", "Id"), T("issue_date", "Fecha de emisión", "date"), T("due_date", "Vencimiento", "date"), T("supplier_name", "Proveedor"), T("supplier_code", "Código de proveedor"), T("category_name", "Categoría"),
      T("doc_kind", "Tipo", "text", { invoice: "Factura", credit_note: "Nota de crédito", debit_note: "Nota de débito", internal: "Comprobante interno" }),
      T("invoice_type", "Letra"), T("point_of_sale", "Punto de venta"), T("doc_number", "Número"), T("currency_code", "Moneda"), T("currency_confirmed", "Moneda confirmada", "bool"), T("exchange_rate", "Tipo de cambio", "num"),
      T("subtotal", "Subtotal", "money"), T("discount", "Descuento", "money"), T("net_taxed", "Neto gravado", "money"), T("net_untaxed", "Neto no gravado", "money"), T("net_exempt", "Exento", "money"),
      T("vat_2_5", "IVA 2,5%", "money"), T("vat_5", "IVA 5%", "money"), T("vat_10_5", "IVA 10,5%", "money"), T("vat_21", "IVA 21%", "money"), T("vat_27", "IVA 27%", "money"),
      T("perc_vat", "Percepción IVA", "money"), T("perc_iibb", "Percepción IIBB", "money"), T("other_taxes", "Otros impuestos", "money"), T("total", "Total", "money"), T("legacy_paid", "Pagado", "money"),
      T("legacy_status", "Estado de pago"), T("payment_method_text", "Medio de pago"), T("products_text", "Productos"), T("internal_note", "Nota interna"), T("created_by_text", "Usuario"),
      T("service_from", "Servicio desde", "date"), T("service_to", "Servicio hasta", "date")],
  },
  gastos: {
    title: "Gastos", perm: "expenses.read", view: "v_expense_list", order: [["expense_date", false], ["id", true]], dateCol: "expense_date", dateLabel: "Fecha del gasto",
    filter: (q, sp) => {
      const f = (k: string) => s(sp, k);
      if (f("q")) q = q.or(`description.ilike.%${f("q")}%,subcategory.ilike.%${f("q")}%`);
      if (f("cat")) q = q.eq("category_name", f("cat"));
      if (f("sub")) q = q.ilike("subcategory", `%${f("sub")}%`);
      if (f("medio")) q = q.eq("payment_method_name", f("medio"));
      if (f("estado") === "paid" || f("estado") === "pending") q = q.eq("status", f("estado"));
      if (isDate(f("fd"))) q = q.gte("expense_date", f("fd"));
      if (isDate(f("fh"))) q = q.lte("expense_date", f("fh"));
      if (/^\d+([.,]\d+)?$/.test(f("min"))) q = q.gte("amount", Number(f("min").replace(",", ".")));
      if (/^\d+([.,]\d+)?$/.test(f("max"))) q = q.lte("amount", Number(f("max").replace(",", ".")));
      if (f("moneda") === "no") q = q.eq("currency_confirmed", false);
      return q;
    },
    cols: [T("number", "Id Contagram", "num"), T("expense_date", "Fecha", "date"), T("status", "Estado", "text", { paid: "Pagado", pending: "Pendiente" }), T("category_name", "Categoría"), T("subcategory", "Subcategoría"),
      T("description", "Descripción"), T("payment_method_name", "Medio de pago"), T("amount", "Monto", "money"), T("currency_code", "Moneda"), T("currency_confirmed", "Moneda confirmada", "bool"), T("created_at", "Fecha de alta", "date")],
  },
};
