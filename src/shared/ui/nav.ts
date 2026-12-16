// Menu principal. `ready:false` = modulo todavia no desarrollado (se muestra apagado, sin link).
export type NavItem = { label: string; href: string; permission: string; ready: boolean };

export const NAV: NavItem[] = [
  { label: "Inicio", href: "/", permission: "dashboard.read", ready: true },
  { label: "Clientes", href: "/clientes", permission: "customers.read", ready: true },
  { label: "Ventas", href: "/ventas", permission: "sales.read", ready: false },
  { label: "Obras", href: "/obras", permission: "projects.read", ready: false },
  { label: "Productos", href: "/productos", permission: "products.read", ready: true },
  { label: "Proveedores", href: "/proveedores", permission: "suppliers.read", ready: true },
  { label: "Compras", href: "/compras", permission: "purchases.read", ready: true },
  { label: "Pedidos", href: "/pedidos", permission: "purchases.read", ready: true },
  { label: "Stock", href: "/stock", permission: "stock.read", ready: false },
  { label: "Logística", href: "/logistica", permission: "logistics.read", ready: false },
  { label: "Facturas", href: "/facturas", permission: "invoices.read", ready: false },
  { label: "Finanzas", href: "/finanzas", permission: "finance.read", ready: false },
  { label: "Importaciones", href: "/importaciones", permission: "imports.read", ready: false },
];
