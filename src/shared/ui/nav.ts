// Menu principal. `ready:false` = modulo todavia no desarrollado (se muestra apagado, sin link).
export type NavItem = { label: string; href: string; permission: string; ready: boolean };

export const NAV: NavItem[] = [
  { label: "Inicio", href: "/", permission: "dashboard.read", ready: true },
  { label: "Clientes", href: "/clientes", permission: "customers.read", ready: false },
  { label: "Ventas", href: "/ventas", permission: "sales.read", ready: false },
  { label: "Obras", href: "/obras", permission: "projects.read", ready: false },
  { label: "Productos", href: "/productos", permission: "products.read", ready: false },
  { label: "Proveedores", href: "/proveedores", permission: "suppliers.read", ready: false },
  { label: "Compras", href: "/compras", permission: "purchases.read", ready: false },
  { label: "Stock", href: "/stock", permission: "stock.read", ready: false },
  { label: "Logística", href: "/logistica", permission: "logistics.read", ready: false },
  { label: "Facturas", href: "/facturas", permission: "invoices.read", ready: false },
  { label: "Finanzas", href: "/finanzas", permission: "finance.read", ready: false },
  { label: "Importaciones", href: "/importaciones", permission: "imports.read", ready: false },
];
