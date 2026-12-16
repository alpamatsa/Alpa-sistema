const COLORS: Record<string, string> = {
  green: "#2E9E6B", purple: "#8A6FD1", yellow: "#C99A1B", red: "#D9576B", lime: "#7FA82A", sky: "#2B9BD1", orange: "#D9822B", gray: "#8A94A6",
};
export function LabelChip({ name, color }: { name: string; color: string }) {
  const c = COLORS[color] ?? COLORS.gray;
  return <span className="inline-block rounded-md px-1.5 py-0.5 text-[11px] font-medium leading-none" style={{ background: `${c}26`, color: c }}>{name}</span>;
}
export const initials = (n: string) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");
