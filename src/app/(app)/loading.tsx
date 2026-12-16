export default function Loading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Cargando">
      <div className="h-8 w-56 animate-pulse rounded bg-surface" />
      <div className="h-4 w-full max-w-2xl animate-pulse rounded bg-surface" />
      <div className="h-10 w-full max-w-sm animate-pulse rounded bg-surface" />
      <div className="space-y-2 rounded-xl border border-line bg-surface p-4">
        {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-5 animate-pulse rounded bg-bg" />)}
      </div>
    </div>
  );
}
