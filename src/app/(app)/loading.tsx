export default function Loading() {
  return (
    <div className="space-y-5" aria-busy="true" aria-label="Cargando">
      <div className="h-8 w-56 animate-pulse rounded-lg bg-brand/10" />
      <div className="h-4 w-full max-w-2xl animate-pulse rounded-lg bg-brand/10" />
      <div className="h-10 w-full max-w-sm animate-pulse rounded-lg bg-brand/10" />
      <div className="space-y-2 glass rounded-2xl p-4">
        {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-5 animate-pulse rounded-lg bg-brand/10" />)}
      </div>
    </div>
  );
}
