import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { ArrowLeft, Clock, ListTodo, Receipt, RotateCcw, Timer } from "lucide-react";
import { Suspense } from "react";
import { toast } from "sonner";
import { useActiveTimer, formatDuration } from "@/hooks/use-active-timer";
import { QuickEditButton } from "@/components/quick-edit-dialog";
import { BulkEditBar, SelectBox, useBulkSelection } from "@/components/bulk-edit-bar";
import { TimeSummaryCards, afterReset } from "@/components/time-summary";

const projectQuery = (id: string) =>
  queryOptions({
    queryKey: ["project-dashboard", id],
    queryFn: async () => {
      const [project, tasks, entries, invoices, expenses] = await Promise.all([
        supabase.from("projects").select("*, client:clients(id,name,default_hourly_rate)").eq("id", id).maybeSingle(),
        supabase.from("tasks").select("*").eq("project_id", id).order("due_date", { ascending: true }),
        supabase.from("task_time_entries").select("*").eq("project_id", id),
        supabase.from("invoices").select("id,number,kind,status,total,issue_date").eq("project_id", id),
        supabase.from("expenses").select("id,label,amount,incurred_on").eq("project_id", id),
      ]);
      const taskIds = (tasks.data ?? []).map((t: any) => t.id);
      let extra: any[] = [];
      if (taskIds.length) {
        const { data } = await supabase.from("task_time_entries").select("*").in("task_id", taskIds).is("project_id", null);
        extra = data ?? [];
      }
      return {
        project: project.data,
        tasks: tasks.data ?? [],
        entries: [...(entries.data ?? []), ...extra],
        invoices: invoices.data ?? [],
        expenses: expenses.data ?? [],
      };
    },
  });

export const Route = createFileRoute("/_authenticated/projects_/$id")({
  head: () => ({
    meta: [
      { title: "Tableau de bord projet — Studio OS" },
      { name: "description", content: "Suivi des tâches, du temps passé et de la facturation d'un projet." },
    ],
  }),
  loader: async ({ context, params }) => {
    await context.queryClient.ensureQueryData(projectQuery(params.id));
  },
  errorComponent: ({ error }) => <div role="alert" className="p-8 text-destructive">{(error as Error).message}</div>,
  notFoundComponent: () => <div className="p-8">Projet introuvable.</div>,
  component: ProjectDashboardPage,
});

export function formatMinutes(min: number) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, "0")}` : `${m} min`;
}

function euros(n: number) {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
}

function ProjectDashboardPage() {
  const { id } = Route.useParams();
  return (
    <div className="p-4 md:p-8 max-w-6xl">
      <Button asChild variant="ghost" size="sm" className="mb-4 -ml-3">
        <Link to="/projects"><ArrowLeft className="h-4 w-4 mr-1" /> Projets</Link>
      </Button>
      <Suspense fallback={<p className="text-muted-foreground">Chargement…</p>}>
        <ProjectDashboard id={id} />
      </Suspense>
    </div>
  );
}

function ProjectDashboard({ id }: { id: string }) {
  const { data } = useSuspenseQuery(projectQuery(id));
  const p: any = data.project;
  if (!p) return <p className="text-muted-foreground">Projet introuvable.</p>;
  return <ProjectDashboardBody id={id} data={data} p={p} />;
}

function ProjectDashboardBody({ id, data, p }: { id: string; data: any; p: any }) {
  const { timer, elapsedMs, elapsedMinutes } = useActiveTimer();
  const qc = useQueryClient();
  const taskIds = new Set(data.tasks.map((t: any) => t.id));
  const timerHere =
    timer && (timer.projectId === id || (timer.taskId && taskIds.has(timer.taskId))) ? timer : null;
  const liveMinutes = timerHere ? elapsedMinutes : 0;
  const entries = afterReset(data.entries as any[], p.time_reset_at);

  const totalMinutes =
    entries.reduce((s: number, e: any) => s + Number(e.minutes || 0), 0) + liveMinutes;
  const doneTasks = data.tasks.filter((t: any) => t.status === "done").length;
  const lateTasks = data.tasks.filter((t: any) => t.due_date && new Date(t.due_date) < new Date() && t.status !== "done").length;
  const billed = data.invoices.filter((i: any) => i.kind === "invoice").reduce((s: number, i: any) => s + Number(i.total || 0), 0);
  const spent = data.expenses.reduce((s: number, e: any) => s + Number(e.amount || 0), 0);
  const rate = Number(p.default_hourly_rate ?? p.client?.default_hourly_rate ?? 0);
  const timeValue = rate > 0 ? (totalMinutes / 60) * rate : null;

  const byTask = new Map<string, number>();
  for (const e of entries as any[]) {
    const key = e.task_id ?? "__none__";
    byTask.set(key, (byTask.get(key) ?? 0) + Number(e.minutes || 0));
  }
  if (timerHere && liveMinutes > 0) {
    const key = timerHere.taskId ?? "__none__";
    byTask.set(key, (byTask.get(key) ?? 0) + liveMinutes);
  }

  async function resetCounter() {
    if (!confirm("Remettre le compteur de temps de ce projet à zéro ? L'historique est conservé mais ne sera plus compté.")) return;
    const { error } = await supabase.from("projects").update({ time_reset_at: new Date().toISOString() } as any).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Compteur remis à zéro.");
    qc.invalidateQueries({ queryKey: ["project-dashboard", id] });
    qc.invalidateQueries({ queryKey: ["client-dashboard"] });
  }

  async function undoReset() {
    const { error } = await supabase.from("projects").update({ time_reset_at: null } as any).eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Historique complet réactivé.");
    qc.invalidateQueries({ queryKey: ["project-dashboard", id] });
    qc.invalidateQueries({ queryKey: ["client-dashboard"] });
  }

  const kpis = [
    { label: "Temps passé", value: formatMinutes(totalMinutes), icon: Timer },
    { label: "Tâches", value: `${doneTasks}/${data.tasks.length}`, icon: ListTodo },
    { label: "En retard", value: String(lateTasks), icon: Clock },
    { label: "Facturé", value: euros(billed), icon: Receipt },
  ];

  const sel = useBulkSelection();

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
      <div>
        <p className="text-xs uppercase tracking-widest text-accent mb-1">Projet</p>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-3xl md:text-4xl">{p.title}</h1>
          <Badge variant="secondary">{p.status}</Badge>
        </div>
        <p className="text-sm text-muted-foreground mt-1">
          {p.client ? <Link to="/clients/$id" params={{ id: p.client.id }} className="hover:text-accent underline-offset-4 hover:underline">{p.client.name}</Link> : "Sans client"}
          {" · "}{p.activity_type ?? "—"}
          {p.budget ? ` · Budget ${euros(Number(p.budget))}` : ""}
        </p>
      </div>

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

      <div className="space-y-2">
        <TimeSummaryCards entries={entries as any[]} liveMinutes={liveMinutes} />
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          {p.time_reset_at ? (
            <>
              <span>Compteur remis à zéro le {new Date(p.time_reset_at).toLocaleDateString("fr-FR")}</span>
              <button type="button" onClick={undoReset} className="hover:text-accent underline underline-offset-4">
                Réafficher tout l'historique
              </button>
            </>
          ) : (
            <span>Toutes les heures enregistrées sont comptées.</span>
          )}
          <Button type="button" variant="outline" size="sm" className="ml-auto" onClick={resetCounter}>
            <RotateCcw className="h-4 w-4 mr-1" /> Remettre le compteur à zéro
          </Button>
        </div>
      </div>



      {(timeValue !== null || spent > 0) && (
        <Card>
          <CardContent className="p-5 grid sm:grid-cols-3 gap-4 text-sm">
            {timeValue !== null && (
              <div><div className="text-muted-foreground text-xs uppercase tracking-wider">Temps valorisé ({rate} €/h)</div><div className="font-serif text-2xl">{euros(timeValue)}</div></div>
            )}
            <div><div className="text-muted-foreground text-xs uppercase tracking-wider">Dépenses</div><div className="font-serif text-2xl">{euros(spent)}</div></div>
            <div><div className="text-muted-foreground text-xs uppercase tracking-wider">Marge estimée</div><div className="font-serif text-2xl">{euros(billed - spent)}</div></div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-2">
          <CardTitle className="font-serif">Tâches liées</CardTitle>
          {data.tasks.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-xs"
              onClick={() =>
                sel.selected.length === data.tasks.length
                  ? sel.clear()
                  : sel.selectAll(data.tasks.map((t: any) => t.id))
              }
            >
              {sel.selected.length === data.tasks.length ? "Tout désélectionner" : "Tout sélectionner"}
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {data.tasks.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune tâche liée à ce projet.</p>
          ) : (
            <>
            <ul className="divide-y divide-border/60">
              {data.tasks.map((t: any) => (
                <li key={t.id} className="relative flex items-center gap-3">
                  <SelectBox
                    checked={sel.isSelected(t.id)}
                    onChange={(v) => sel.toggle(t.id, v)}
                    label={`Sélectionner ${t.title}`}
                  />
                  <Link
                    to="/tasks"
                    search={{ task: t.id }}
                    className="flex-1 min-w-0 py-3 pl-2 pr-10 rounded-md flex flex-wrap items-center justify-between gap-2 text-sm hover:bg-secondary/60 transition-colors"
                  >
                    <div className="min-w-0">
                      <div className={t.status === "done" ? "line-through text-muted-foreground" : ""}>{t.title}</div>
                      <div className="text-xs text-muted-foreground">
                        {t.due_date ? new Date(t.due_date).toLocaleDateString("fr-FR") : "Sans échéance"} · {t.priority}
                      </div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="text-xs text-muted-foreground">{formatMinutes(byTask.get(t.id) ?? 0)}</span>
                      <Badge variant="secondary">{t.status}</Badge>
                    </div>
                  </Link>
                  <div className="absolute right-0 top-1/2 -translate-y-1/2">
                    <QuickEditButton entity="task" row={t} label={`Édition rapide de ${t.title}`} />
                  </div>
                </li>
              ))}
              {byTask.get("__none__") ? (
                <li className="py-3 flex items-center justify-between text-sm text-muted-foreground">
                  <span>Temps sans tâche</span>
                  <span>{formatMinutes(byTask.get("__none__")!)}</span>
                </li>
              ) : null}
            </ul>
            <BulkEditBar entity="task" ids={sel.selected} onClear={sel.clear} />
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="font-serif">Facturation</CardTitle></CardHeader>
        <CardContent>
          {data.invoices.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucun devis ni facture lié.</p>
          ) : (
            <ul className="divide-y divide-border/60">
              {data.invoices.map((i: any) => (
                <li key={i.id} className="relative">
                  <Link
                    to="/finance"
                    search={{ invoice: i.id }}
                    className="py-3 pl-2 pr-10 -mx-2 rounded-md flex items-center justify-between gap-2 text-sm hover:bg-secondary/60 transition-colors"
                  >
                    <span>{i.kind === "quote" ? "Devis" : "Facture"} {i.number ?? "—"} · {new Date(i.issue_date).toLocaleDateString("fr-FR")}</span>
                    <span className="flex items-center gap-3"><Badge variant="secondary">{i.status}</Badge>{euros(Number(i.total || 0))}</span>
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
  );
}