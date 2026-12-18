// Se vuelve a montar en cada navegación: dispara la entrada suave de cada pantalla (ver .page-enter en globals.css).
export default function Template({ children }: { children: React.ReactNode }) {
  return <div className="page-enter">{children}</div>;
}
