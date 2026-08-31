import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Link } from "@tanstack/react-router";
import { Briefcase, ListTodo, Receipt, Timer } from "lucide-react";
import { useActiveTimer, formatDuration } from "@/hooks/use-active-timer";
import { QuickEditButton } from "@/components/quick-edit-dialog";
import { BulkEditBar, SelectBox, useBulkSelection } from "@/components/bulk-edit-bar";
import { TimeSummaryCards, computePeriods } from "@/components/time-summary";

function euros(n: number) {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
}
function formatMinutes(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
}

export const clientDashboardQuery = (id: string) =>
  queryOptions({
    queryKey: ["client-dashboard", id],
    queryFn: async () => {
      const [projects, tasks, entries, invoices, opportunities] = await Promise.all([
        supabase.from("projects").select("id,title,status,activity_type,due_date,time_reset_at").eq("client_id", id).order("created_at", { ascending: false }),
        supabase.from("tasks").select("id,title,status,priority,due_date,project_id").eq("client_id", id),
        supabase.from("task_time_entries").select("minutes,project_id,task_id,client_id,occurred_on,created_at").eq("client_id", id),
        supabase.from("invoices").select("id,number,kind,status,total,issue_date").eq("client_id", id).order("issue_date", { ascending: false }),
        supabase.from("opportunities").select("id,title,stage,amount").eq("client_id", id),
      ]);
      const projectIds = (projects.data ?? []).map((p: any) => p.id);
      let projectTasks: any[] = [];
      let projectEntries: any[] = [];
      if (projectIds.length) {
        const [t, e] = await Promise.all([
          supabase.from("tasks").select("id,title,status,priority,due_date,project_id").in("project_id", projectIds),
          supabase.from("task_time_entries").select("minutes,project_id,task_id,client_id,occurred_on,created_at").in("project_id", projectIds),
        ]);
        projectTasks = t.data ?? [];
        projectEntries = e.data ?? [];
      }
      const taskMap = new Map<string, any>();
      for (const t of [...(tasks.data ?? []), ...projectTasks]) taskMap.set(t.id, t);
      const dedupEntries = [...(entries.data ?? []), ...projectEntries.filter((e: any) => e.client_id !== id)];
      return {
        projects: projects.data ?? [],
        tasks: [...taskMap.values()],
        entries: dedupEntries,
        invoices: invoices.data ?? [],
        opportunities: opportunities.data ?? [],
      };
    },
  });

export function ClientDashboard({ id }: { id: string }) {
  const { data } = useSuspenseQuery(clientDashboardQuery(id));
  const { timer, elapsedMs, elapsedMinutes } = useActiveTimer();
  const sel = useBulkSelection();
  const projectIds = new Set(data.projects.map((p: any) => p.id));
  const taskIds = new Set(data.tasks.map((t: any) => t.id));
  const timerHere =
    timer &&
    (timer.clientId === id ||
      (timer.projectId && projectIds.has(timer.projectId)) ||
      (timer.taskId && taskIds.has(timer.taskId)))
      ? timer
      : null;
  const liveMinutes = timerHere ? elapsedMinutes : 0;

  const resetMap = new Map<string, string | null>(data.projects.map((p: any) => [p.id, p.time_reset_at ?? null]));
  const entries = (data.entries as any[]).filter((e) => {
    const r = e.project_id ? resetMap.get(e.project_id) : null;
    if (!r) return true;
    const raw = e.created_at ?? e.occurred_on;
    return !raw || new Date(raw).getTime() >= new Date(r).getTime();
  });

  const totalMinutes =
    entries.reduce((s: number, e: any) => s + Number(e.minutes || 0), 0) + liveMinutes;
  const doneTasks = data.tasks.filter((t: any) => t.status === "done").length;
  const lateTasks = data.tasks.filter((t: any) => t.due_date && new Date(t.due_date) < new Date() && t.status !== "done").length;
  const activeProjects = data.projects.filter((p: any) => !["archived", "published"].includes(p.status)).length;
  const billed = data.invoices.filter((i: any) => i.kind === "invoice").reduce((s: number, i: any) => s + Number(i.total || 0), 0);
  const collected = data.invoices.filter((i: any) => i.status === "paid").reduce((s: number, i: any) => s + Number(i.total || 0), 0);
  const pipeline = data.opportunities.filter((o: any) => !["won", "lost"].includes(o.stage)).reduce((s: number, o: any) => s + Number(o.amount || 0), 0);

  const minutesByProject = new Map<string, number>();
  const entriesByProject = new Map<string, any[]>();
  for (const e of entries as any[]) {
    const key = e.project_id ?? "__none__";
    minutesByProject.set(key, (minutesByProject.get(key) ?? 0) + Number(e.minutes || 0));
    entriesByProject.set(key, [...(entriesByProject.get(key) ?? []), e]);
  }
  if (timerHere && liveMinutes > 0) {
    const key = timerHere.projectId ?? "__none__";
    minutesByProject.set(key, (minutesByProject.get(key) ?? 0) + liveMinutes);
  }

  const kpis = [
    { label: "Projets actifs", value: `${activeProjects}/${data.projects.length}`, icon: Briefcase },
    { label: "Tâches terminées", value: `${doneTasks}/${data.tasks.length}`, icon: ListTodo },
    { label: "Temps passé", value: formatMinutes(totalMinutes), icon: Timer },
    { label: "CA facturé", value: euros(billed), icon: Receipt },
  ];

  return (
    <div className="space-y-6">
      {timerHere && (
        <div className="flex items-center gap-3 rounded-lg border border-accent/40 bg-accent/5 px-4 py-3">
          <Timer className={`h-4 w-4 text-accent ${timerHere.paused ? "" : "animate-pulse"}`} />
          <span className="font-serif text-2xl tabular-nums">{formatDuration(elapsedMs)}</span>
          <span className="text-sm text-muted-foreground truncate">
            {timerHere.paused ? "En pause" : "En cours"}
            {timerHere.label ? ` · ${timerHere.label}` : ""}
          </span>
        </div>
      )}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((k) => (
          <Card key={k.label}>
            <CardContent className="p-5">
              <div className="flex items-center justify-between text-muted-foreground text-xs uppercase tracking-wider mb-3">
                <span>{k.label}</span>
                <k.icon className="h-4 w-4" />
              </div>
              <div className="font-serif text-2xl md:text-3xl">{k.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      <TimeSummaryCards entries={entries} liveMinutes={liveMinutes} title="Temps par période — tous projets" />

      <Card>
        <CardContent className="p-5 grid sm:grid-cols-3 gap-4 text-sm">
          <div><div className="text-muted-foreground text-xs uppercase tracking-wider">CA encaissé</div><div className="font-serif text-2xl">{euros(collected)}</div></div>
          <div><div className="text-muted-foreground text-xs uppercase tracking-wider">Pipeline</div><div className="font-serif text-2xl">{euros(pipeline)}</div></div>
          <div><div className="text-muted-foreground text-xs uppercase tracking-wider">Tâches en retard</div><div className="font-serif text-2xl">{lateTasks}</div></div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="font-serif">Projets & temps passé</CardTitle></CardHeader>
        <CardContent>
          {data.projects.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun projet pour ce client.</p>
          ) : (
            <ul className="divide-y divide-border/60">
              <li className="hidden sm:grid grid-cols-[1fr_repeat(4,5.5rem)] gap-2 pb-2 text-[11px] uppercase tracking-wider text-muted-foreground">
                <span>Projet</span><span className="text-right">Semaine</span><span className="text-right">Mois</span><span className="text-right">Année</span><span className="text-right">Total</span>
              </li>
              {data.projects.map((p: any) => {
                const pTasks = data.tasks.filter((t: any) => t.project_id === p.id);
                const live = timerHere && timerHere.projectId === p.id ? liveMinutes : 0;
                const per = computePeriods(entriesByProject.get(p.id) ?? [], live);
                return (
                  <li key={p.id} className="py-3 grid gap-2 sm:grid-cols-[1fr_repeat(4,5.5rem)] sm:items-center text-sm">
                    <div className="min-w-0">
                      <Link to="/projects/$id" params={{ id: p.id }} className="hover:text-accent underline-offset-4 hover:underline">{p.title}</Link>
                      <div className="text-xs text-muted-foreground">
                        {pTasks.filter((t: any) => t.status === "done").length}/{pTasks.length} tâches · {p.activity_type ?? "—"}
                        {p.time_reset_at ? ` · remis à zéro le ${new Date(p.time_reset_at).toLocaleDateString("fr-FR")}` : ""}
                      </div>
                      <div className="sm:hidden mt-1 flex items-center gap-3">
                        <Badge variant="secondary">{p.status}</Badge>
                        <QuickEditButton entity="project" row={p} label={`Édition rapide de ${p.title}`} />
                      </div>
                    </div>
                    <span className="text-xs text-muted-foreground sm:text-right tabular-nums">{formatMinutes(per.week)}</span>
                    <span className="text-xs text-muted-foreground sm:text-right tabular-nums">{formatMinutes(per.month)}</span>
                    <span className="text-xs text-muted-foreground sm:text-right tabular-nums">{formatMinutes(per.year)}</span>
                    <span className="text-xs sm:text-right tabular-nums">{formatMinutes(minutesByProject.get(p.id) ?? 0)}</span>
                  </li>
                );
              })}
              {minutesByProject.get("__none__") ? (
                <li className="py-3 flex items-center justify-between text-sm text-muted-foreground">
                  <span>Temps hors projet</span>
                  <span>{formatMinutes(minutesByProject.get("__none__")!)}</span>
                </li>
              ) : null}
            </ul>
          )}
        </CardContent>
      </Card>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader className="flex-row items-center justify-between gap-2">
            <CardTitle className="font-serif">Tâches en cours</CardTitle>
            {data.tasks.filter((t: any) => t.status !== "done").length > 0 && (
              <button
                type="button"
                className="text-xs text-muted-foreground hover:text-accent"
                onClick={() => {
                  const ids = data.tasks.filter((t: any) => t.status !== "done").slice(0, 12).map((t: any) => t.id);
                  sel.selected.length === ids.length ? sel.clear() : sel.selectAll(ids);
                }}
              >
                Tout sélectionner
              </button>
            )}
          </CardHeader>
          <CardContent>
            {data.tasks.filter((t: any) => t.status !== "done").length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune tâche en cours.</p>
            ) : (
              <>
              <ul className="divide-y divide-border/60">
                {data.tasks.filter((t: any) => t.status !== "done").slice(0, 12).map((t: any) => (
                  <li key={t.id} className="relative flex items-center gap-3">
                    <SelectBox
                      checked={sel.isSelected(t.id)}
                      onChange={(v) => sel.toggle(t.id, v)}
                      label={`Sélectionner ${t.title}`}
                    />
                    <Link
                      to="/tasks"
                      search={{ task: t.id }}
                      className="flex-1 min-w-0 py-2.5 pl-2 pr-10 rounded-md flex items-center justify-between gap-2 text-sm hover:bg-secondary/60 transition-colors"
                    >
                      <span className="min-w-0 truncate">{t.title}</span>
                      <span className="text-xs text-muted-foreground shrink-0">
                        {t.due_date ? new Date(t.due_date).toLocaleDateString("fr-FR") : "—"}
                      </span>
                    </Link>
                    <div className="absolute right-0 top-1/2 -translate-y-1/2">
                      <QuickEditButton entity="task" row={t} label={`Édition rapide de ${t.title}`} />
                    </div>
                  </li>
                ))}
              </ul>
              <BulkEditBar entity="task" ids={sel.selected} onClear={sel.clear} />
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="font-serif">Devis & factures</CardTitle></CardHeader>
          <CardContent>
            {data.invoices.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucun document de facturation.</p>
            ) : (
              <ul className="divide-y divide-border/60">
                {data.invoices.slice(0, 12).map((i: any) => (
                  <li key={i.id} className="relative">
                    <Link
                      to="/finance"
                      search={{ invoice: i.id }}
                      className="py-2.5 pl-2 pr-10 -mx-2 rounded-md flex items-center justify-between gap-2 text-sm hover:bg-secondary/60 transition-colors"
                    >
                      <span className="truncate">{i.kind === "quote" ? "Devis" : "Facture"} {i.number ?? "—"}</span>
                      <span className="flex items-center gap-2 shrink-0"><Badge variant="secondary">{i.status}</Badge>{euros(Number(i.total || 0))}</span>
                    </Link>
                    <div className="absolute right-0 top-1/2 -translate-y-1/2">
                      <QuickEditButton entity="invoice" row={i} label="Édition rapide du document" />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}