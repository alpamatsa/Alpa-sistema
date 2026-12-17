"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { moveProjectAction } from "@/modules/projects/actions";
import { LabelChip, initials } from "@/shared/ui/project-chips";

export type KCard = { id: string; title: string; stageId: string; position: number; dueAt: string | null; address: string | null; assignees: string[]; labels: { name: string; color: string }[] };
export type KStage = { id: string; name: string; done: boolean; hiddenCount?: number };

const dueInfo = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso), now = new Date();
  const text = d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit", timeZone: "America/Argentina/Buenos_Aires" });
  return { text, late: d.getTime() < now.getTime() - 86_400_000 };
};

export function Kanban({ stages, cards: initial, canMove }: { stages: KStage[]; cards: KCard[]; canMove: boolean }) {
  const router = useRouter();
  const [cards, setCards] = useState(initial);
  const [over, setOver] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [, start] = useTransition();

  function drop(stageId: string, beforeId: string | null, id: string) {
    setOver(null);
    const col = cards.filter((c) => c.stageId === stageId && c.id !== id).sort((a, b) => a.position - b.position);
    const idx = beforeId ? col.findIndex((c) => c.id === beforeId) : col.length;
    const prev = idx > 0 ? col[idx - 1].position : null, next = idx >= 0 && idx < col.length ? col[idx].position : null;
    const pos = prev === null && next === null ? 1000 : prev === null ? (next as number) - 1000 : next === null ? prev + 1000 : (prev + next) / 2;
    const before = cards;
    setCards(cards.map((c) => (c.id === id ? { ...c, stageId, position: pos } : c)));
    start(async () => {
      const r = await moveProjectAction(id, stageId, pos);
      if (r.error) { setCards(before); setError(r.error); } else setError(null);
    });
  }

  return (
    <div>
      {error && <p role="alert" className="mb-2 text-sm text-danger">{error}</p>}
      <div className="flex items-start gap-3 overflow-x-auto pb-4">
        {stages.map((s) => {
          const col = cards.filter((c) => c.stageId === s.id).sort((a, b) => a.position - b.position);
          return (
            <section key={s.id} aria-label={s.name}
              onDragOver={(e) => { if (canMove) { e.preventDefault(); setOver(s.id); } }}
              onDragLeave={() => setOver((o) => (o === s.id ? null : o))}
              onDrop={(e) => { e.preventDefault(); const id = e.dataTransfer.getData("text/plain"); if (id) drop(s.id, null, id); }}
              className={`glass w-72 shrink-0 rounded-2xl p-3 transition-colors ${over === s.id ? "ring-2 ring-brand/50" : ""}`}>
              <h2 className="mb-2 flex items-center justify-between px-1 text-sm font-semibold">
                <span>{s.name}</span><span className="chip">{col.length + (s.hiddenCount ?? 0)}</span>
              </h2>
              <div className="max-h-[70vh] space-y-2 overflow-y-auto">
                {col.map((c) => {
                  const due = dueInfo(c.dueAt);
                  return (
                    <article key={c.id} draggable={canMove}
                      onDragStart={(e) => { e.dataTransfer.setData("text/plain", c.id); e.dataTransfer.effectAllowed = "move"; }}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); const id = e.dataTransfer.getData("text/plain"); if (id && id !== c.id) drop(s.id, c.id, id); }}
                      onClick={() => router.push(`/obras/${c.id}`)} className="glow-card cursor-pointer rounded-xl border border-line bg-raised/80 p-3 shadow-sm">
                      {c.labels.length > 0 && <div className="mb-1.5 flex flex-wrap gap-1">{c.labels.map((l) => <LabelChip key={l.name} {...l} />)}</div>}
                      <Link href={`/obras/${c.id}`} className="text-sm font-medium hover:underline" onClick={(e) => e.stopPropagation()}>{c.title}</Link>
                      {c.address && <p className="mt-0.5 truncate text-xs text-muted" title={c.address}>{c.address}</p>}
                      {(due || c.assignees.length > 0) && (
                        <div className="mt-2 flex items-center justify-between gap-2">
                          {due ? <span className={`text-xs ${due.late && !s.done ? "text-danger" : "text-muted"}`}>{due.text}</span> : <span />}
                          <div className="flex -space-x-1.5">{c.assignees.slice(0, 4).map((a) => <span key={a} title={a} className="grid h-6 w-6 place-items-center rounded-full bg-brand/15 text-[10px] font-semibold text-brand-fg ring-2 ring-[rgb(var(--bg,255_255_255))]">{initials(a)}</span>)}</div>
                        </div>
                      )}
                    </article>
                  );
                })}
                {col.length === 0 && <p className="px-1 py-3 text-center text-xs text-muted">Sin obras</p>}
                {s.hiddenCount ? <p className="px-1 text-center text-xs text-muted">+ {s.hiddenCount} más anteriores. <Link href="?fin=1" className="underline">Ver todas</Link></p> : null}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}
