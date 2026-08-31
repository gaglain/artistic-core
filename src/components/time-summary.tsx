import { useMemo } from "react";

export type TimeEntryLike = {
  minutes: number | string | null;
  occurred_on?: string | null;
  created_at?: string | null;
  project_id?: string | null;
};

export function formatMinutes(min: number) {
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
}

function startOfWeek(d: Date) {
  const x = new Date(d);
  const day = (x.getDay() + 6) % 7; // lundi = 0
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - day);
  return x;
}

export type Periods = { week: number; month: number; year: number; total: number };

export function computePeriods(entries: TimeEntryLike[], liveMinutes = 0): Periods {
  const now = new Date();
  const w = startOfWeek(now);
  const m = new Date(now.getFullYear(), now.getMonth(), 1);
  const y = new Date(now.getFullYear(), 0, 1);
  const acc: Periods = { week: liveMinutes, month: liveMinutes, year: liveMinutes, total: liveMinutes };
  for (const e of entries) {
    const min = Number(e.minutes || 0);
    if (!min) continue;
    acc.total += min;
    const raw = e.occurred_on ?? e.created_at;
    if (!raw) continue;
    const d = new Date(raw);
    if (Number.isNaN(d.getTime())) continue;
    if (d >= y) acc.year += min;
    if (d >= m) acc.month += min;
    if (d >= w) acc.week += min;
  }
  return acc;
}

/** Garde uniquement les entrées postérieures à la remise à zéro du projet. */
export function afterReset<T extends TimeEntryLike>(entries: T[], resetAt?: string | null): T[] {
  if (!resetAt) return entries;
  const t = new Date(resetAt).getTime();
  return entries.filter((e) => {
    const raw = e.created_at ?? e.occurred_on;
    if (!raw) return true;
    return new Date(raw).getTime() >= t;
  });
}

export function TimeSummaryCards({
  entries,
  liveMinutes = 0,
  title = "Temps par période",
}: {
  entries: TimeEntryLike[];
  liveMinutes?: number;
  title?: string;
}) {
  const p = useMemo(() => computePeriods(entries, liveMinutes), [entries, liveMinutes]);
  const items = [
    { label: "Cette semaine", value: p.week },
    { label: "Ce mois", value: p.month },
    { label: "Cette année", value: p.year },
    { label: "Total", value: p.total },
  ];
  return (
    <div className="rounded-lg border border-border bg-card p-5">
      <p className="text-xs uppercase tracking-wider text-muted-foreground mb-4">{title}</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        {items.map((i) => (
          <div key={i.label}>
            <div className="text-xs text-muted-foreground">{i.label}</div>
            <div className="font-serif text-2xl tabular-nums">{formatMinutes(i.value)}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
