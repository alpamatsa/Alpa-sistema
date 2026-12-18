// Iconos de linea (24x24). Sin librerias: cada uno es un trazo SVG simple.
const P: Record<string, React.ReactNode> = {
  inicio: <path d="M3 10.5 12 3l9 7.5V21H3zM9.5 21v-6h5v6" />,
  clientes: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2.3.6 3.5 2.5 3.5 5.7" /></>,
  ventas: <path d="M3 17l6-6 4 4 8-8M15 7h6v6" />,
  obras: <path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" />,
  productos: <path d="M21 8 12 3 3 8v8l9 5 9-5zM3 8l9 5 9-5M12 13v8" />,
  proveedores: <><path d="M1.5 6h12.5v10H1.5zM14 9h4l3.5 3.5V16H14z" /><circle cx="6" cy="18" r="2" /><circle cx="17.5" cy="18" r="2" /></>,
  compras: <><path d="M3 4h2l2.4 11h11l2-8H6.2" /><circle cx="9" cy="20" r="1.5" /><circle cx="17" cy="20" r="1.5" /></>,
  pedidos: <path d="M8 4h8v3H8zM6 5.5H5V21h14V5.5h-1M9 12h6M9 16h6" />,
  stock: <path d="M3 7h18v4H3zM5 11v9h14v-9M10 15h4" />,
  logistica: <><path d="M12 21s7-6.2 7-11a7 7 0 1 0-14 0c0 4.8 7 11 7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  calculadora: <><rect x="5" y="3" width="14" height="18" rx="2" /><path d="M8.5 7.5h7M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 16h.01M12 16h.01M15.5 16h.01" /></>,
  presupuestos: <path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h5" />,
  facturas: <path d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7" />,
  gastos: <path d="M4 5h16v14H4zM4 9.5h16M8 15h3" />,
  finanzas: <><circle cx="12" cy="12" r="9" /><path d="M12 7v10M15 9.5c0-1.2-1.3-2-3-2s-3 .8-3 2 1.3 1.8 3 2.2 3 1 3 2.2-1.3 2-3 2-3-.8-3-2" /></>,
  importaciones: <><path d="M2.5 14.5h19L19 20H5z" /><path d="M5.5 14.5V10h4v4.5M9.5 14.5V10h4v4.5M13.5 14.5v-3h5v3M7.5 10V7h4v3" /></>,
  usuarios: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.3c2.2.7 3.5 2.6 3.5 5.7" /></>,
  seguros: <path d="M12 3 4.5 6v5.5c0 4.6 3.1 8.2 7.5 9.5 4.4-1.3 7.5-4.9 7.5-9.5V6zM8.8 12l2.3 2.3 4.2-4.6" />,
  personal: <><circle cx="12" cy="7.5" r="3.5" /><path d="M5 20.5c0-4 3.1-6.5 7-6.5s7 2.500 7 6.500M9 4.500l-1-1.500M15 4.500l1-1.500" /></>,
  andamios: <path d="M5 3v18M19 3v18M5 7.500h14M5 13.500h14M5 19.500h14M5 7.500l14 6M19 7.500l-14 6" />,
  panel: <path d="M3 4.5h18v15H3zM9 4.5v15" />,
  tema: <path d="M20 14.5A8.5 8.5 0 1 1 9.5 4 6.5 6.5 0 0 0 20 14.5z" />,
  salir: <path d="M10 4H4v16h6M15 8l4 4-4 4M19 12H9" />,
};

export function Icon({ name, className = "h-[1.15rem] w-[1.15rem]" }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
      className={`shrink-0 ${className}`} aria-hidden="true">{P[name] ?? P.inicio}</svg>
  );
}
