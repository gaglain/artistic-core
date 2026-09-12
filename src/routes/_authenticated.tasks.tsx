import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, useQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RichTextEditor } from "@/components/rich-text-editor";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Plus, Trash2, Clock, Timer, ArrowUp, ArrowDown, FileDown } from "lucide-react";
import { Suspense, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { NotionImportDialog } from "@/components/notion-import-dialog";
import { TaskAttachments } from "@/components/task-attachments";
import { PdfPreviewDialog, buildTasksPdfHtml } from "@/components/pdf-preview-dialog";

const tasksQuery = queryOptions({
  queryKey: ["tasks"],
  queryFn: async () =>
    (await supabase
      .from("tasks")
      .select("id,title,project_id,client_id,assignee_id,status,priority,due_date,completed_at,tags,is_recurring,created_at,updated_at,estimated_minutes,hourly_rate, project:projects(id,title,default_hourly_rate,client_id,client:clients(id,name)), time_entries:task_time_entries(id,minutes,occurred_on,note)")
      .order("created_at", { ascending: false })).data ?? [],
});

// Les descriptions (HTML riche, parfois lourd) ne sont chargées qu'à la demande.
async function fetchDescriptions(ids: string[]): Promise<Record<string, string>> {
  const map: Record<string, string> = {};
  for (let i = 0; i < ids.length; i += 100) {
    const { data } = await supabase.from("tasks").select("id,description").in("id", ids.slice(i, i + 100));
    for (const row of data ?? []) map[row.id] = row.description ?? "";
  }
  return map;
}
const projectsListQuery = queryOptions({
  queryKey: ["projects-simple"],
  queryFn: async () => (await supabase.from("projects").select("id,title,default_hourly_rate").order("title")).data ?? [],
});
const clientsListQuery = queryOptions({
  queryKey: ["clients-simple"],
  queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [],
});

export const Route = createFileRoute("/_authenticated/tasks")({
  head: () => ({ meta: [{ title: "Tâches — Studio OS" }] }),
  validateSearch: (search: Record<string, unknown>) => ({
    task: typeof search.task === "string" ? search.task : undefined,
  }),
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData(tasksQuery),
      context.queryClient.ensureQueryData(projectsListQuery),
      context.queryClient.ensureQueryData(clientsListQuery),
    ]);
  },
  component: TasksPage,
});

const STATUSES = ["todo", "in_progress", "review", "recurring", "done", "archived"];
const STATUS_LABEL: Record<string, string> = {
  todo: "À faire",
  in_progress: "En cours",
  review: "En revue",
  recurring: "Récurrent / Journalier",
  done: "Terminé",
  archived: "Archivée",
};

function totalMinutes(t: any): number {
  return (t.time_entries ?? []).reduce((s: number, e: any) => s + (e.minutes ?? 0), 0);
}
function fmtDuration(min: number): string {
  if (!min) return "0 min";
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h${m ? String(m).padStart(2, "0") : ""}` : `${m} min`;
}
function taskRate(t: any): number | null {
  return t.hourly_rate ?? t.project?.default_hourly_rate ?? null;
}
function taskCost(t: any): number | null {
  const rate = taskRate(t);
  if (!rate) return null;
  return (totalMinutes(t) / 60) * Number(rate);
}

function TasksPage() {
  return (
    <div className="p-8 max-w-7xl">
      <div className="flex items-start justify-between mb-8">
        <div>
          <p className="text-xs uppercase tracking-widest text-accent mb-1">Focus</p>
          <h1 className="font-serif text-4xl">Tâches</h1>
        </div>
      </div>
      <Suspense fallback={null}><TasksModule /></Suspense>
    </div>
  );
}

function TasksModule() {
  const { data } = useSuspenseQuery(tasksQuery);
  const { data: projects } = useSuspenseQuery(projectsListQuery);
  const { data: clients } = useSuspenseQuery(clientsListQuery);
  const qc = useQueryClient();
  const { task: taskParam } = Route.useSearch();
  const navigate = Route.useNavigate();
  const [createOpen, setCreateOpen] = useState(false);
  const [detailTask, setDetailTask] = useState<any | null>(null);
  const [search, setSearch] = useState("");
  const [fProject, setFProject] = useState<string>("all");
  const [fClient, setFClient] = useState<string>("all");
  const [fPriority, setFPriority] = useState<string>("all");
  const [fStatus, setFStatus] = useState<string>("open");
  const [fDue, setFDue] = useState<string>("all");
  const [sortBy, setSortBy] = useState<string>("created_desc");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [createDesc, setCreateDesc] = useState("");
  const [pdfPreview, setPdfPreview] = useState<{ html: string; title: string } | null>(null);

  useEffect(() => {
    if (!taskParam) return;
    const found = (data as any[]).find((t) => t.id === taskParam);
    if (found) setDetailTask(found);
  }, [taskParam, data]);

  const filtered = useMemo(() => {
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endToday = new Date(startToday); endToday.setDate(endToday.getDate() + 1);
    const endWeek = new Date(startToday); endWeek.setDate(endWeek.getDate() + 7);
    const q = search.trim().toLowerCase();
    let list = (data as any[]).filter((t) => {
      if (q && !String(t.title ?? "").toLowerCase().includes(q)) return false;
      if (fProject !== "all" && (t.project_id ?? "") !== fProject) return false;
      if (fClient !== "all" && (t.project?.client_id ?? "") !== fClient) return false;
      if (fPriority !== "all" && (t.priority ?? "normal") !== fPriority) return false;
      if (fStatus === "open" && ["done", "archived"].includes(t.status)) return false;
      else if (fStatus !== "all" && fStatus !== "open" && t.status !== fStatus) return false;
      if (fDue !== "all") {
        const d = t.due_date ? new Date(t.due_date) : null;
        if (fDue === "none" && d) return false;
        if (fDue === "overdue" && (!d || d >= startToday || ["done", "archived"].includes(t.status))) return false;
        if (fDue === "today" && (!d || d < startToday || d >= endToday)) return false;
        if (fDue === "week" && (!d || d < startToday || d >= endWeek)) return false;
      }
      return true;
    });
    const priorityRank: Record<string, number> = { urgent: 0, high: 1, normal: 2, low: 3 };
    list = [...list].sort((a, b) => {
      switch (sortBy) {
        case "due_asc": {
          const da = a.due_date ? new Date(a.due_date).getTime() : Infinity;
          const db = b.due_date ? new Date(b.due_date).getTime() : Infinity;
          return da - db;
        }
        case "due_desc": {
          const da = a.due_date ? new Date(a.due_date).getTime() : -Infinity;
          const db = b.due_date ? new Date(b.due_date).getTime() : -Infinity;
          return db - da;
        }
        case "priority":
          return (priorityRank[a.priority ?? "normal"] ?? 9) - (priorityRank[b.priority ?? "normal"] ?? 9);
        case "title":
          return String(a.title ?? "").localeCompare(String(b.title ?? ""));
        case "created_asc":
          return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
        default:
          return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
    });
    return list;
  }, [data, search, fProject, fClient, fPriority, fStatus, fDue, sortBy]);

  const visibleIds = useMemo(() => filtered.map((t: any) => t.id as string), [filtered]);
  const allVisibleSelected = visibleIds.length > 0 && visibleIds.every((id) => selected.has(id));

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }
  function toggleAllVisible() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allVisibleSelected) visibleIds.forEach((id) => next.delete(id));
      else visibleIds.forEach((id) => next.add(id));
      return next;
    });
  }
  function clearSelection() {
    setSelected(new Set());
  }

  async function bulkApply(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    const form = new FormData(e.currentTarget);
    const patch: {
      status?: string;
      completed_at?: string | null;
      priority?: string;
      project_id?: string | null;
      due_date?: string;
      hourly_rate?: number;
    } = {};
    const status = String(form.get("status") || "");
    const priority = String(form.get("priority") || "");
    const projectRaw = form.get("project_id");
    const dueRaw = form.get("due_date");
    const rateRaw = form.get("hourly_rate");
    if (status) {
      patch.status = status;
      if (status === "recurring") (patch as any).is_recurring = true;
      patch.completed_at = status === "done" ? new Date().toISOString() : null;
    }
    if (priority) patch.priority = priority;
    if (projectRaw !== null && projectRaw !== "__keep__") {
      patch.project_id = projectRaw ? String(projectRaw) : null;
    }
    if (typeof dueRaw === "string" && dueRaw !== "" && dueRaw !== "__keep__") {
      patch.due_date = new Date(dueRaw).toISOString();
    }
    if (typeof rateRaw === "string" && rateRaw !== "" && rateRaw !== "__keep__") {
      patch.hourly_rate = Number(rateRaw);
    }
    if (Object.keys(patch).length === 0) {
      toast.error("Rien à modifier — choisis au moins un champ.");
      return;
    }
    setBulkBusy(true);
    const { error } = await supabase.from("tasks").update(patch).in("id", ids);
    setBulkBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`${ids.length} tâche(s) modifiée(s).`);
    setBulkOpen(false);
    clearSelection();
    qc.invalidateQueries({ queryKey: ["tasks"] });
  }

  async function bulkDelete() {
    const ids = Array.from(selected);
    if (ids.length === 0) return;
    if (!confirm(`Supprimer ${ids.length} tâche(s) ? Cette action est irréversible.`)) return;
    setBulkBusy(true);
    const { error } = await supabase.from("tasks").delete().in("id", ids);
    setBulkBusy(false);
    if (error) return toast.error(error.message);
    toast.success(`${ids.length} tâche(s) supprimée(s).`);
    clearSelection();
    qc.invalidateQueries({ queryKey: ["tasks"] });
  }

  const activeFilterCount = [
    search.trim() ? 1 : 0,
    fProject !== "all" ? 1 : 0,
    fClient !== "all" ? 1 : 0,
    fPriority !== "all" ? 1 : 0,
    fStatus !== "open" ? 1 : 0,
    fDue !== "all" ? 1 : 0,
  ].reduce((s, n) => s + n, 0);

  function resetFilters() {
    setSearch(""); setFProject("all"); setFClient("all");
    setFPriority("all"); setFStatus("open"); setFDue("all"); setSortBy("created_desc");
  }

  const totals = useMemo(() => {
    let minutes = 0;
    let billable = 0;
    for (const t of filtered) {
      const m = totalMinutes(t);
      minutes += m;
      const c = taskCost(t);
      if (c) billable += c;
    }
    return { minutes, billable };
  }, [filtered]);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const hEst = Number(form.get("estimated_hours") || 0);
    const mEst = Number(form.get("estimated_minutes_extra") || 0);
    const estMinutes = hEst * 60 + mEst;
    const { error } = await supabase.from("tasks").insert({
      title: String(form.get("title") ?? ""),
      description: String(form.get("description") || "") || null,
      project_id: String(form.get("project_id") || "") || null,
      priority: String(form.get("priority") || "normal"),
      due_date: form.get("due_date") ? new Date(String(form.get("due_date"))).toISOString() : null,
      estimated_minutes: estMinutes > 0 ? estMinutes : null,
      hourly_rate: form.get("hourly_rate") ? Number(form.get("hourly_rate")) : null,
    });
    if (error) return toast.error(error.message);
    toast.success("Tâche créée.");
    setCreateOpen(false);
    setCreateDesc("");
    qc.invalidateQueries({ queryKey: ["tasks"] });
  }

  async function toggle(t: any) {
    const done = t.status !== "done";
    const back = t.is_recurring ? "recurring" : "todo";
    await supabase.from("tasks").update({
      status: done ? "done" : back,
      completed_at: done ? new Date().toISOString() : null,
    }).eq("id", t.id);
    qc.invalidateQueries({ queryKey: ["tasks"] });
  }

  async function setStatus(t: any, status: string) {
    await supabase.from("tasks").update({
      status,
      is_recurring: status === "recurring" ? true : t.is_recurring ?? false,
      completed_at: status === "done" ? new Date().toISOString() : null,
    }).eq("id", t.id);
    qc.invalidateQueries({ queryKey: ["tasks"] });
  }

  return (
    <>
      {/* Summary strip */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
        <SummaryCard label="Tâches" value={String(filtered.length)} />
        <SummaryCard label="En cours" value={String(filtered.filter((t: any) => t.status === "in_progress").length)} />
        <SummaryCard label="Temps saisi" value={fmtDuration(totals.minutes)} />
        <SummaryCard label="Valorisation" value={totals.billable.toLocaleString("fr-FR", { style: "currency", currency: "EUR" })} />
      </div>

      {/* Filters */}
      <div className="mb-4 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-2 items-end">
        <div className="col-span-2 lg:col-span-2">
          <Label className="text-[10px] uppercase tracking-widest text-muted-foreground">Recherche</Label>
          <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Titre, description…" className="h-9" />
        </div>
        <div>
          <Label className="text-[10px] uppercase tracking-widest text-muted-foreground">Projet</Label>
          <select value={fProject} onChange={(e) => setFProject(e.target.value)} className="w-full h-9 rounded-md border border-input bg-transparent px-2 text-sm">
            <option value="all">Tous</option>
            <option value="">Sans projet</option>
            {projects.map((p: any) => <option key={p.id} value={p.id}>{p.title}</option>)}
          </select>
        </div>
        <div>
          <Label className="text-[10px] uppercase tracking-widest text-muted-foreground">Client</Label>
          <select value={fClient} onChange={(e) => setFClient(e.target.value)} className="w-full h-9 rounded-md border border-input bg-transparent px-2 text-sm">
            <option value="all">Tous</option>
            <option value="">Sans client</option>
            {clients.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        <div>
          <Label className="text-[10px] uppercase tracking-widest text-muted-foreground">Priorité</Label>
          <select value={fPriority} onChange={(e) => setFPriority(e.target.value)} className="w-full h-9 rounded-md border border-input bg-transparent px-2 text-sm">
            <option value="all">Toutes</option>
            <option value="urgent">Urgente</option>
            <option value="high">Haute</option>
            <option value="normal">Normale</option>
            <option value="low">Basse</option>
          </select>
        </div>
        <div>
          <Label className="text-[10px] uppercase tracking-widest text-muted-foreground">Statut</Label>
          <select value={fStatus} onChange={(e) => setFStatus(e.target.value)} className="w-full h-9 rounded-md border border-input bg-transparent px-2 text-sm">
            <option value="open">Ouvertes</option>
            <option value="all">Toutes</option>
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </div>
        <div>
          <Label className="text-[10px] uppercase tracking-widest text-muted-foreground">Échéance</Label>
          <div className="flex gap-1">
            <select value={fDue} onChange={(e) => setFDue(e.target.value)} className="grow h-9 rounded-md border border-input bg-transparent px-2 text-sm">
              <option value="all">Toutes</option>
              <option value="overdue">En retard</option>
              <option value="today">Aujourd'hui</option>
              <option value="week">7 jours</option>
              <option value="none">Sans date</option>
            </select>
            <Button
              type="button"
              variant={sortBy === "due_asc" ? "secondary" : "outline"}
              size="icon"
              className="h-9 w-9 shrink-0"
              title="Tri échéance croissante"
              onClick={() => setSortBy("due_asc")}
            >
              <ArrowUp className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant={sortBy === "due_desc" ? "secondary" : "outline"}
              size="icon"
              className="h-9 w-9 shrink-0"
              title="Tri échéance décroissante"
              onClick={() => setSortBy("due_desc")}
            >
              <ArrowDown className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </div>
      <div className="mb-4 flex items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2">
          <Label className="text-[10px] uppercase tracking-widest text-muted-foreground">Tri</Label>
          <select value={sortBy} onChange={(e) => setSortBy(e.target.value)} className="h-8 rounded-md border border-input bg-transparent px-2 text-xs">
            <option value="created_desc">Récentes</option>
            <option value="created_asc">Anciennes</option>
            <option value="due_asc">Échéance ↑</option>
            <option value="due_desc">Échéance ↓</option>
            <option value="priority">Priorité</option>
            <option value="title">Titre</option>
          </select>
          <span className="text-muted-foreground">{filtered.length} / {data.length}</span>
        </div>
        {activeFilterCount > 0 && (
          <Button variant="ghost" size="sm" onClick={resetFilters} className="h-7 text-xs">Réinitialiser</Button>
        )}
      </div>

      <Tabs defaultValue="list">
        <div className="flex items-center justify-between mb-4">
          <TabsList>
            <TabsTrigger value="list">Liste</TabsTrigger>
            <TabsTrigger value="kanban">Kanban</TabsTrigger>
            <TabsTrigger value="calendar">Calendrier</TabsTrigger>
          </TabsList>
          <Dialog open={createOpen} onOpenChange={setCreateOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground"><Plus className="h-4 w-4 mr-1" /> Nouvelle tâche</Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg">
              <DialogHeader><DialogTitle className="font-serif text-2xl">Nouvelle tâche</DialogTitle></DialogHeader>
              <form onSubmit={create} className="space-y-4">
                <div><Label htmlFor="t-title">Titre</Label><Input id="t-title" name="title" required /></div>
                <div>
                  <Label>Description</Label>
                  <RichTextEditor value={createDesc} onChange={setCreateDesc} />
                  <input type="hidden" name="description" value={createDesc} />
                </div>
                <div>
                  <Label htmlFor="t-project">Projet</Label>
                  <select id="t-project" name="project_id" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                    <option value="">—</option>
                    {projects.map((p: any) => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="t-priority">Priorité</Label>
                    <select id="t-priority" name="priority" defaultValue="normal" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                      <option value="low">Basse</option>
                      <option value="normal">Normale</option>
                      <option value="high">Haute</option>
                      <option value="urgent">Urgente</option>
                    </select>
                  </div>
                  <div><Label htmlFor="t-due">Échéance</Label><Input id="t-due" name="due_date" type="date" /></div>
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <div><Label htmlFor="t-est-h">Estim. (h)</Label><Input id="t-est-h" name="estimated_hours" type="number" min={0} step={1} placeholder="0" /></div>
                  <div><Label htmlFor="t-est-m">Estim. (min)</Label><Input id="t-est-m" name="estimated_minutes_extra" type="number" min={0} max={59} step={5} placeholder="0" /></div>
                  <div><Label htmlFor="t-rate">Taux €/h</Label><Input id="t-rate" name="hourly_rate" type="number" min={0} step={1} placeholder="hérité du projet" /></div>
                </div>
                <DialogFooter>
                  <Button type="submit" className="bg-accent hover:bg-accent/90 text-accent-foreground">Créer</Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
          <div className="ml-2"><NotionImportDialog projects={projects as any} /></div>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="ml-2"
            title="Exporter les tâches affichées en PDF (avec descriptions)"
            onClick={async () => {
              const descs = await fetchDescriptions((filtered as any[]).map((t) => t.id));
              setPdfPreview({
                html: buildTasksPdfHtml((filtered as any[]).map((t) => ({ ...t, description: descs[t.id] ?? "" })), STATUS_LABEL),
                title: `Tâches (${filtered.length})`,
              });
            }}
          >
            <FileDown className="h-4 w-4 mr-1" /> Export PDF
          </Button>
        </div>

        <TabsContent value="list">
          <ListView
            tasks={filtered}
            onOpen={setDetailTask}
            onToggle={toggle}
            selected={selected}
            onToggleSelect={toggleOne}
            allSelected={allVisibleSelected}
            onToggleAll={toggleAllVisible}
          />
        </TabsContent>
        <TabsContent value="kanban">
          <KanbanView tasks={filtered} onOpen={setDetailTask} onSetStatus={setStatus} />
        </TabsContent>
        <TabsContent value="calendar">
          <CalendarView tasks={filtered} onOpen={setDetailTask} />
        </TabsContent>
      </Tabs>

      <TaskDetailDialog
        task={detailTask}
        onClose={() => {
          setDetailTask(null);
          if (taskParam) navigate({ search: { task: undefined }, replace: true });
        }}
        projects={projects}
      />

      {pdfPreview && (
        <PdfPreviewDialog html={pdfPreview.html} title={pdfPreview.title} onClose={() => setPdfPreview(null)} />
      )}

      {selected.size > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-40 bg-card border border-border shadow-lg rounded-full px-4 py-2 flex items-center gap-3">
          <span className="text-sm font-medium">{selected.size} sélectionnée{selected.size > 1 ? "s" : ""}</span>
          <div className="h-4 w-px bg-border" />
          <Button size="sm" variant="outline" onClick={() => setBulkOpen(true)} disabled={bulkBusy}>Modifier</Button>
          <Button
            size="sm"
            variant="outline"
            disabled={bulkBusy}
            onClick={async () => {
              const sel = (filtered as any[]).filter((t) => selected.has(t.id));
              const descs = await fetchDescriptions(sel.map((t) => t.id));
              setPdfPreview({
                html: buildTasksPdfHtml(sel.map((t) => ({ ...t, description: descs[t.id] ?? "" })), STATUS_LABEL),
                title: `Tâches sélectionnées (${selected.size})`,
              });
            }}
          >
            <FileDown className="h-3.5 w-3.5 mr-1" /> PDF
          </Button>
          <Button size="sm" variant="outline" onClick={bulkDelete} disabled={bulkBusy} className="text-destructive hover:text-destructive">
            <Trash2 className="h-3.5 w-3.5 mr-1" /> Supprimer
          </Button>
          <Button size="sm" variant="ghost" onClick={clearSelection} disabled={bulkBusy}>Annuler</Button>
        </div>
      )}

      <Dialog open={bulkOpen} onOpenChange={setBulkOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-serif text-2xl">Modifier {selected.size} tâche(s)</DialogTitle>
          </DialogHeader>
          <form onSubmit={bulkApply} className="space-y-4">
            <p className="text-xs text-muted-foreground">Laisse « Conserver » pour ne pas toucher au champ.</p>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Statut</Label>
                <select name="status" defaultValue="" className="w-full h-9 rounded-md border border-input bg-transparent px-2 text-sm">
                  <option value="">Conserver</option>
                  {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                </select>
              </div>
              <div>
                <Label>Priorité</Label>
                <select name="priority" defaultValue="" className="w-full h-9 rounded-md border border-input bg-transparent px-2 text-sm">
                  <option value="">Conserver</option>
                  <option value="low">Basse</option>
                  <option value="normal">Normale</option>
                  <option value="high">Haute</option>
                  <option value="urgent">Urgente</option>
                </select>
              </div>
            </div>
            <div>
              <Label>Projet</Label>
              <select name="project_id" defaultValue="__keep__" className="w-full h-9 rounded-md border border-input bg-transparent px-2 text-sm">
                <option value="__keep__">Conserver</option>
                <option value="">— Aucun —</option>
                {projects.map((p: any) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <Label>Échéance</Label>
                <Input name="due_date" type="date" />
                <p className="text-[10px] text-muted-foreground mt-1">Vide = conserver.</p>
              </div>
              <div>
                <Label>Taux €/h</Label>
                <Input name="hourly_rate" type="number" min={0} step={1} placeholder="Conserver" />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setBulkOpen(false)} disabled={bulkBusy}>Annuler</Button>
              <Button type="submit" disabled={bulkBusy} className="bg-accent hover:bg-accent/90 text-accent-foreground">
                {bulkBusy ? "Application…" : "Appliquer"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs uppercase tracking-widest text-muted-foreground">{label}</p>
        <p className="font-serif text-2xl mt-1">{value}</p>
      </CardContent>
    </Card>
  );
}

function TaskMeta({ t }: { t: any }) {
  const spent = totalMinutes(t);
  const est = t.estimated_minutes ?? 0;
  const rate = taskRate(t);
  const cost = taskCost(t);
  return (
    <div className="flex items-center gap-2 flex-wrap text-xs">
      {t.project?.title && <Badge variant="outline">{t.project.title}</Badge>}
      {t.priority && t.priority !== "normal" && <Badge variant="secondary">{t.priority}</Badge>}
      {t.due_date && <span className="text-muted-foreground">📅 {new Date(t.due_date).toLocaleDateString("fr-FR")}</span>}
      {(spent > 0 || est > 0) && (
        <span className="text-muted-foreground inline-flex items-center gap-1">
          <Clock className="h-3 w-3" /> {fmtDuration(spent)}{est ? ` / ${fmtDuration(est)}` : ""}
        </span>
      )}
      {rate && cost != null && (
        <span className="text-accent">
          {cost.toLocaleString("fr-FR", { style: "currency", currency: "EUR" })}
        </span>
      )}
    </div>
  );
}

function ListView({
  tasks,
  onOpen,
  onToggle,
  selected,
  onToggleSelect,
  allSelected,
  onToggleAll,
}: {
  tasks: any[];
  onOpen: (t: any) => void;
  onToggle: (t: any) => void;
  selected: Set<string>;
  onToggleSelect: (id: string) => void;
  allSelected: boolean;
  onToggleAll: () => void;
}) {
  if (tasks.length === 0) {
    return <div className="p-12 text-center border border-dashed border-border rounded-lg"><p className="text-muted-foreground">Aucune tâche.</p></div>;
  }
  return (
    <div className="border border-border/60 rounded-lg divide-y divide-border/60 bg-card">
      <div className="p-2 pl-3 flex items-center gap-3 bg-secondary/30 text-xs">
        <Checkbox checked={allSelected} onCheckedChange={onToggleAll} aria-label="Tout sélectionner" />
        <span className="text-muted-foreground uppercase tracking-widest text-[10px]">
          {allSelected ? "Tout désélectionner" : "Tout sélectionner"}
        </span>
      </div>
      {tasks.map((t) => (
        <div
          key={t.id}
          className={`p-3 flex items-start gap-3 hover:bg-secondary/30 cursor-pointer ${selected.has(t.id) ? "bg-accent/5" : ""}`}
          onClick={() => onOpen(t)}
        >
          <div onClick={(e) => e.stopPropagation()} className="pt-0.5">
            <Checkbox
              checked={selected.has(t.id)}
              onCheckedChange={() => onToggleSelect(t.id)}
              aria-label="Sélectionner la tâche"
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className={`text-sm ${t.status === "done" ? "line-through text-muted-foreground" : ""}`}>{t.title}</div>
            <div className="mt-1"><TaskMeta t={t} /></div>
          </div>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onToggle(t); }}
            className="shrink-0"
            title={t.status === "done" ? "Marquer à faire" : "Marquer terminé"}
          >
            <Badge variant={t.status === "done" ? "secondary" : "outline"} className="text-xs cursor-pointer hover:bg-secondary">
              {STATUS_LABEL[t.status] ?? t.status}
            </Badge>
          </button>
        </div>
      ))}
    </div>
  );
}

function KanbanView({ tasks, onOpen, onSetStatus }: { tasks: any[]; onOpen: (t: any) => void; onSetStatus: (t: any, s: string) => void }) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
      {STATUSES.map((status) => (
        <div
          key={status}
          className="bg-secondary/40 rounded-lg p-3 min-h-[320px]"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            const id = e.dataTransfer.getData("text/plain");
            const t = tasks.find((x) => x.id === id);
            if (t && t.status !== status) onSetStatus(t, status);
          }}
        >
          <div className="text-xs uppercase tracking-widest text-muted-foreground mb-3">{STATUS_LABEL[status]}</div>
          <div className="space-y-2">
            {tasks.filter((t: any) => t.status === status).map((t: any) => (
              <div
                key={t.id}
                draggable
                onDragStart={(e) => e.dataTransfer.setData("text/plain", t.id)}
                onClick={() => onOpen(t)}
                className="p-3 bg-card rounded-md border border-border/60 cursor-pointer hover:border-accent/60"
              >
                <div className="text-sm">{t.title}</div>
                <div className="mt-2"><TaskMeta t={t} /></div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

function CalendarView({ tasks, onOpen }: { tasks: any[]; onOpen: (t: any) => void }) {
  const [monthCursor, setMonthCursor] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const start = new Date(monthCursor);
  const dayOfWeek = (start.getDay() + 6) % 7; // Monday=0
  const gridStart = new Date(start);
  gridStart.setDate(1 - dayOfWeek);
  const cells: Date[] = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    return d;
  });

  const byDay = useMemo(() => {
    const map = new Map<string, any[]>();
    for (const t of tasks) {
      if (!t.due_date) continue;
      const key = new Date(t.due_date).toISOString().slice(0, 10);
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(t);
    }
    return map;
  }, [tasks]);

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <Button variant="ghost" size="sm" onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() - 1, 1))}>←</Button>
        <div className="font-serif text-xl capitalize">
          {monthCursor.toLocaleDateString("fr-FR", { month: "long", year: "numeric" })}
        </div>
        <Button variant="ghost" size="sm" onClick={() => setMonthCursor(new Date(monthCursor.getFullYear(), monthCursor.getMonth() + 1, 1))}>→</Button>
      </div>
      <div className="grid grid-cols-7 gap-px bg-border/60 rounded-lg overflow-hidden border border-border/60">
        {["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((d) => (
          <div key={d} className="bg-secondary/60 text-xs uppercase tracking-widest text-muted-foreground p-2 text-center">{d}</div>
        ))}
        {cells.map((d, i) => {
          const inMonth = d.getMonth() === monthCursor.getMonth();
          const key = d.toISOString().slice(0, 10);
          const dayTasks = byDay.get(key) ?? [];
          const isToday = key === new Date().toISOString().slice(0, 10);
          return (
            <div key={i} className={`bg-card min-h-[110px] p-1.5 text-xs ${inMonth ? "" : "opacity-40"}`}>
              <div className={`text-right mb-1 ${isToday ? "text-accent font-semibold" : "text-muted-foreground"}`}>{d.getDate()}</div>
              <div className="space-y-1">
                {dayTasks.slice(0, 3).map((t: any) => (
                  <button
                    key={t.id}
                    onClick={() => onOpen(t)}
                    className={`w-full text-left px-1.5 py-1 rounded truncate ${t.status === "done" ? "bg-muted line-through text-muted-foreground" : "bg-accent/15 text-accent hover:bg-accent/25"}`}
                  >
                    {t.title}
                  </button>
                ))}
                {dayTasks.length > 3 && <div className="text-muted-foreground">+{dayTasks.length - 3}…</div>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function TaskDetailDialog({ task, onClose, projects }: { task: any | null; onClose: () => void; projects: any[] }) {
  const qc = useQueryClient();
  const open = !!task;
  const [descHtml, setDescHtml] = useState<string>("");
  const [pdfPreview, setPdfPreview] = useState<{ html: string; title: string } | null>(null);
  const { data: fetchedDesc } = useQuery({
    queryKey: ["task-description", task?.id],
    enabled: !!task,
    queryFn: async () => {
      const { data } = await supabase.from("tasks").select("description").eq("id", task.id).single();
      return data?.description ?? "";
    },
  });
  useEffect(() => { if (fetchedDesc !== undefined) setDescHtml(fetchedDesc); }, [fetchedDesc, task?.id]);

  async function save(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!task) return;
    const f = new FormData(e.currentTarget);
    const hEst = Number(f.get("estimated_hours") || 0);
    const mEst = Number(f.get("estimated_minutes_extra") || 0);
    const estMinutes = hEst * 60 + mEst;
    const patch: any = {
      title: String(f.get("title") ?? "").trim() || task.title,
      description: String(f.get("description") ?? "") || null,
      project_id: String(f.get("project_id") || "") || null,
      priority: String(f.get("priority") || "normal"),
      status: String(f.get("status") || task.status),
      due_date: f.get("due_date") ? new Date(String(f.get("due_date"))).toISOString() : null,
      estimated_minutes: estMinutes > 0 ? estMinutes : null,
      hourly_rate: f.get("hourly_rate") ? Number(f.get("hourly_rate")) : null,
    };
    if (patch.status === "recurring") patch.is_recurring = true;
    patch.completed_at = patch.status === "done" ? task.completed_at ?? new Date().toISOString() : null;
    const { error } = await supabase.from("tasks").update(patch).eq("id", task.id);
    if (error) return toast.error(error.message);
    toast.success("Tâche mise à jour.");
    qc.invalidateQueries({ queryKey: ["tasks"] });
    qc.invalidateQueries({ queryKey: ["task-description", task.id] });
    onClose();
  }

  async function addEntry(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!task) return;
    const f = new FormData(e.currentTarget);
    const h = Number(f.get("h") || 0);
    const m = Number(f.get("m") || 0);
    const minutes = h * 60 + m;
    if (minutes <= 0) return toast.error("Durée requise");
    const { data: userData } = await supabase.auth.getUser();
    const { error } = await supabase.from("task_time_entries").insert({
      task_id: task.id,
      user_id: userData.user?.id ?? null,
      minutes,
      occurred_on: String(f.get("occurred_on") || new Date().toISOString().slice(0, 10)),
      note: String(f.get("note") || "") || null,
    });
    if (error) return toast.error(error.message);
    toast.success("Temps ajouté.");
    (e.currentTarget as HTMLFormElement).reset();
    qc.invalidateQueries({ queryKey: ["tasks"] });
  }

  async function removeEntry(id: string) {
    const { error } = await supabase.from("task_time_entries").delete().eq("id", id);
    if (error) return toast.error(error.message);
    qc.invalidateQueries({ queryKey: ["tasks"] });
  }

  if (!task) return null;
  const estH = Math.floor((task.estimated_minutes ?? 0) / 60);
  const estM = (task.estimated_minutes ?? 0) % 60;
  const spent = totalMinutes(task);
  const rate = taskRate(task);
  const cost = taskCost(task);
  const entries = [...(task.time_entries ?? [])].sort((a: any, b: any) => (a.occurred_on < b.occurred_on ? 1 : -1));

  return (
    <Dialog open={open} onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle className="font-serif text-2xl">Tâche</DialogTitle></DialogHeader>

        <form onSubmit={save} className="space-y-4">
          <div><Label htmlFor="d-title">Titre</Label><Input id="d-title" name="title" defaultValue={task.title} required /></div>
          <div>
            <Label>Description</Label>
            <RichTextEditor value={descHtml} onChange={setDescHtml} />
            <input type="hidden" name="description" value={descHtml} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <Label htmlFor="d-project">Projet</Label>
              <select id="d-project" name="project_id" defaultValue={task.project_id ?? ""} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                <option value="">—</option>
                {projects.map((p: any) => <option key={p.id} value={p.id}>{p.title}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor="d-status">Statut</Label>
              <select id="d-status" name="status" defaultValue={task.status} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
              </select>
            </div>
            <div>
              <Label htmlFor="d-priority">Priorité</Label>
              <select id="d-priority" name="priority" defaultValue={task.priority ?? "normal"} className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                <option value="low">Basse</option>
                <option value="normal">Normale</option>
                <option value="high">Haute</option>
                <option value="urgent">Urgente</option>
              </select>
            </div>
            <div>
              <Label htmlFor="d-due">Échéance</Label>
              <Input id="d-due" name="due_date" type="date" defaultValue={task.due_date ? new Date(task.due_date).toISOString().slice(0, 10) : ""} />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div><Label htmlFor="d-est-h">Estim. (h)</Label><Input id="d-est-h" name="estimated_hours" type="number" min={0} defaultValue={estH} /></div>
            <div><Label htmlFor="d-est-m">Estim. (min)</Label><Input id="d-est-m" name="estimated_minutes_extra" type="number" min={0} max={59} step={5} defaultValue={estM} /></div>
            <div><Label htmlFor="d-rate">Taux €/h</Label><Input id="d-rate" name="hourly_rate" type="number" min={0} step={1} defaultValue={task.hourly_rate ?? ""} placeholder={task.project?.default_hourly_rate ? `projet: ${task.project.default_hourly_rate}€` : ""} /></div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() =>
                setPdfPreview({
                  html: buildTasksPdfHtml([{ ...task, description: descHtml }], STATUS_LABEL),
                  title: `Tâche — ${task.title}`,
                })
              }
            >
              <FileDown className="h-4 w-4 mr-1" /> PDF
            </Button>
            <Button type="submit" className="bg-accent hover:bg-accent/90 text-accent-foreground">Enregistrer</Button>
          </DialogFooter>
        </form>

        {pdfPreview && (
          <PdfPreviewDialog html={pdfPreview.html} title={pdfPreview.title} onClose={() => setPdfPreview(null)} />
        )}

        <TaskAttachments taskId={task.id} />

        <div className="mt-6 border-t border-border/60 pt-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-serif text-xl flex items-center gap-2"><Timer className="h-5 w-5" /> Temps passé</h3>
            <div className="text-sm text-muted-foreground">
              {fmtDuration(spent)}
              {task.estimated_minutes ? ` / ${fmtDuration(task.estimated_minutes)}` : ""}
              {rate && cost != null ? ` · ${cost.toLocaleString("fr-FR", { style: "currency", currency: "EUR" })} (${rate}€/h)` : ""}
            </div>
          </div>

          <form onSubmit={addEntry} className="grid grid-cols-1 sm:grid-cols-5 gap-2 mb-4">
            <Input name="h" type="number" min={0} step={1} placeholder="Heures" />
            <Input name="m" type="number" min={0} max={59} step={5} placeholder="Minutes" />
            <Input name="occurred_on" type="date" defaultValue={new Date().toISOString().slice(0, 10)} />
            <Input name="note" placeholder="Note (optionnelle)" className="sm:col-span-1" />
            <Button type="submit" size="sm">Ajouter</Button>
          </form>

          {entries.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune saisie pour l'instant.</p>
          ) : (
            <div className="border border-border/60 rounded-lg divide-y divide-border/60">
              {entries.map((e: any) => (
                <div key={e.id} className="p-3 flex items-center gap-3 text-sm">
                  <div className="w-24 text-muted-foreground">{new Date(e.occurred_on).toLocaleDateString("fr-FR")}</div>
                  <div className="w-20 font-medium">{fmtDuration(e.minutes)}</div>
                  <div className="flex-1 text-muted-foreground">{e.note}</div>
                  <Button variant="ghost" size="icon" onClick={() => removeEntry(e.id)}><Trash2 className="h-4 w-4" /></Button>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
