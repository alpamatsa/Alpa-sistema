// Menu principal. `ready:false` = modulo todavia no desarrollado (se muestra apagado, sin link).
export type NavItem = { label: string; href: string; permission: string; ready: boolean };
export type NavGroup = { label: string; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  { label: "Inicio", items: [
    { label: "Inicio", href: "/", permission: "dashboard.read", ready: true },
  ] },
  { label: "Comercial", items: [
    { label: "Clientes", href: "/clientes", permission: "customers.read", ready: true },
    { label: "Presupuestos", href: "/presupuestos", permission: "quotes.read", ready: true },
    { label: "Ventas", href: "/ventas", permission: "sales.read", ready: true },
    { label: "Obras", href: "/obras", permission: "projects.read", ready: true },
  ] },
  { label: "Abastecimiento", items: [
    { label: "Proveedores", href: "/proveedores", permission: "suppliers.read", ready: true },
    { label: "Compras", href: "/compras", permission: "purchases.read", ready: true },
    { label: "Importaciones", href: "/importaciones", permission: "purchases.read", ready: true },
  ] },
  { label: "Productos y depósito", items: [
    { label: "Productos", href: "/productos", permission: "products.read", ready: true },
    { label: "Stock", href: "/stock", permission: "stock.read", ready: true },
    { label: "Logística", href: "/logistica", permission: "logistics.read", ready: true },
    { label: "Calculadora", href: "/calculadora", permission: "logistics.read", ready: true },
  ] },
  { label: "Finanzas", items: [
    { label: "Gastos", href: "/gastos", permission: "expenses.read", ready: true },
    { label: "Facturas", href: "/facturas", permission: "invoices.read", ready: false },
    { label: "Finanzas", href: "/finanzas", permission: "finance.read", ready: false },
  ] },
  { label: "Seguros y personal", items: [
    { label: "Seguros", href: "/seguros", permission: "insurance.read", ready: true },
    { label: "Personal", href: "/personal", permission: "workers.read", ready: true },
    { label: "Andamios", href: "/andamios", permission: "scaffolds.read", ready: true },
  ] },
  { label: "Sistema", items: [
    { label: "Usuarios y roles", href: "/usuarios", permission: "users.read", ready: true },
  ] },
];

export const NAV: NavItem[] = NAV_GROUPS.flatMap((g) => g.items);
