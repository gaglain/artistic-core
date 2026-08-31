import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { Pause, Play, Square, Timer, X, ChevronDown, Check, Search, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

const STORAGE_KEY = "time-tracker-state-v1";

type Running = {
  taskId: string | null;
  projectId: string | null;
  clientId: string | null;
  label: string;
  startedAt: number; // epoch ms of current segment start (null if paused)
  accumulatedMs: number;
  paused: boolean;
};

function fmt(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function TimeTrackerWidget() {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [clientId, setClientId] = useState<string>("all");
  const [projectId, setProjectId] = useState<string>("all");
  const [taskId, setTaskId] = useState<string>("");
  const [taskOpen, setTaskOpen] = useState(false);
  const [taskSearch, setTaskSearch] = useState("");
  const [label, setLabel] = useState<string>("");
  const [running, setRunning] = useState<Running | null>(null);
  const [, setTick] = useState(0);
  const hydrated = useRef(false);

  const { data: clients = [] } = useQuery({
    queryKey: ["tt-clients"],
    queryFn: async () => (await supabase.from("clients").select("id,name").order("name")).data ?? [],
  });
  const { data: projects = [] } = useQuery({
    queryKey: ["tt-projects"],
    queryFn: async () => (await supabase.from("projects").select("id,title,client_id").order("title")).data ?? [],
  });
  const { data: tasks = [] } = useQuery({
    queryKey: ["tt-tasks"],
    queryFn: async () =>
      (
        await supabase
          .from("tasks")
          .select("id,title,status,project_id,client_id")
          .neq("status", "done")
          .order("created_at", { ascending: false })
          .limit(300)
      ).data ?? [],
  });

  // hydrate from localStorage
  useEffect(() => {
    if (hydrated.current) return;
    hydrated.current = true;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const s = JSON.parse(raw) as Running;
        if (s && typeof s.startedAt === "number") {
          setRunning(s);
          setTaskId(s.taskId ?? "");
          setLabel(s.label ?? "");
          setOpen(true);
        }
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (!hydrated.current) return;
    if (running) localStorage.setItem(STORAGE_KEY, JSON.stringify(running));
    else localStorage.removeItem(STORAGE_KEY);
    window.dispatchEvent(new Event("time-tracker-change"));
  }, [running]);

  useEffect(() => {
    if (!running || running.paused) return;
    const i = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(i);
  }, [running]);

  const filteredProjects = useMemo(
    () => (clientId === "all" ? projects : projects.filter((p: any) => p.client_id === clientId)),
    [projects, clientId],
  );
  const filteredTasks = useMemo(
    () =>
      tasks.filter((t: any) => {
        if (projectId !== "all" && t.project_id !== projectId) return false;
        if (clientId !== "all") {
          const proj = projects.find((p: any) => p.id === t.project_id);
          if (t.client_id !== clientId && proj?.client_id !== clientId) return false;
        }
        return true;
      }),
    [tasks, projects, projectId, clientId],
  );
  const searchedTasks = useMemo(() => {
    const q = taskSearch.trim().toLowerCase();
    if (!q) return filteredTasks;
    return filteredTasks.filter((t: any) => t.title.toLowerCase().includes(q));
  }, [filteredTasks, taskSearch]);

  async function markTaskDone(id: string) {
    const { error } = await supabase
      .from("tasks")
      .update({ status: "done", completed_at: new Date().toISOString() })
      .eq("id", id);
    if (error) return toast.error(error.message);
    toast.success("Tâche marquée terminée.");
    if (taskId === id) setTaskId("");
    if (running?.taskId === id) setRunning({ ...running, taskId: null });
    qc.invalidateQueries({ queryKey: ["tt-tasks"] });
    qc.invalidateQueries({ queryKey: ["tasks"] });
  }

  const activeTask = tasks.find((t: any) => t.id === (running?.taskId ?? taskId));
  const activeProject = projects.find((p: any) => p.id === (running?.projectId ?? projectId));
  const activeClient = clients.find((c: any) => c.id === (running?.clientId ?? clientId));
  const activeLabel =
    running?.taskId
      ? activeTask?.title ?? "Tâche"
      : running?.label || activeProject?.title || activeClient?.name || "Temps libre";
  const elapsed = running ? running.accumulatedMs + (running.paused ? 0 : Date.now() - running.startedAt) : 0;

  function start() {
    setRunning({
      taskId: taskId || null,
      projectId: projectId !== "all" ? projectId : null,
      clientId: clientId !== "all" ? clientId : null,
      label: label.trim(),
      startedAt: Date.now(),
      accumulatedMs: 0,
      paused: false,
    });
  }

  function togglePause() {
    setRunning((r) => {
      if (!r) return r;
      if (r.paused) return { ...r, paused: false, startedAt: Date.now() };
      return { ...r, paused: true, accumulatedMs: r.accumulatedMs + (Date.now() - r.startedAt) };
    });
  }

  async function stop() {
    if (!running) return;
    const totalMs = running.accumulatedMs + (running.paused ? 0 : Date.now() - running.startedAt);
    const minutes = Math.round(totalMs / 60000);
    const snapshot = running;
    setRunning(null);
    if (minutes < 1) {
      toast.info("Moins d'une minute : rien enregistré.");
      return;
    }
    const { data: userData } = await supabase.auth.getUser();
    const { error } = await supabase.from("task_time_entries").insert({
      task_id: snapshot.taskId,
      project_id: snapshot.projectId,
      client_id: snapshot.clientId,
      label: snapshot.label || null,
      user_id: userData.user?.id ?? null,
      minutes,
      occurred_on: new Date().toISOString().slice(0, 10),
      note: snapshot.label ? `Chronomètre — ${snapshot.label}` : "Chronomètre",
    });
    if (error) return toast.error(error.message);
    toast.success(`${minutes} min enregistrées.`);
    setLabel("");
    qc.invalidateQueries({ queryKey: ["tasks"] });
  }

  if (!open) {
    return (
      <button
        onClick={() => setOpen(true)}
        className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 shadow-lg hover:border-accent transition-colors"
      >
        <Timer className="h-4 w-4 text-accent" />
        <span className="text-sm tabular-nums">{running ? fmt(elapsed) : "Chrono"}</span>
      </button>
    );
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-lg border border-border bg-card shadow-xl">
      <div className="flex items-center justify-between border-b border-border/60 px-3 py-2">
        <div className="flex items-center gap-2 text-sm">
          <Timer className="h-4 w-4 text-accent" />
          <span className="uppercase tracking-wider text-xs text-muted-foreground">Compteur de temps</span>
        </div>
        <button onClick={() => setOpen(false)} className="text-muted-foreground hover:text-foreground">
          {running ? <ChevronDown className="h-4 w-4" /> : <X className="h-4 w-4" />}
        </button>
      </div>

      <div className="p-3 space-y-3">
        {running ? (
          <div>
            <div className="font-serif text-3xl tabular-nums">{fmt(elapsed)}</div>
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm text-muted-foreground truncate">{activeLabel}</div>
              {running.taskId && (
                <button
                  onClick={() => markTaskDone(running.taskId!)}
                  title="Marquer la tâche terminée"
                  className="flex shrink-0 items-center gap-1 rounded border border-border px-1.5 py-0.5 text-xs text-muted-foreground hover:border-green-600 hover:text-green-600"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" /> Terminer
                </button>
              )}
            </div>
          </div>
        ) : (
          <>
            <Select value={clientId} onValueChange={(v) => { setClientId(v); setProjectId("all"); setTaskId(""); }}>
              <SelectTrigger><SelectValue placeholder="Client" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les clients</SelectItem>
                {clients.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={projectId} onValueChange={(v) => { setProjectId(v); setTaskId(""); }}>
              <SelectTrigger><SelectValue placeholder="Projet" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les projets</SelectItem>
                {filteredProjects.map((p: any) => (
                  <SelectItem key={p.id} value={p.id}>{p.title}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Popover open={taskOpen} onOpenChange={(o) => { setTaskOpen(o); if (!o) setTaskSearch(""); }}>
              <PopoverTrigger asChild>
                <Button variant="outline" className="w-full justify-between font-normal">
                  <span className="truncate">{taskId ? filteredTasks.find((t: any) => t.id === taskId)?.title ?? tasks.find((t: any) => t.id === taskId)?.title ?? "Tâche" : "Tâche (optionnel)"}</span>
                  <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                <div className="border-b border-border/60 p-2">
                  <Input
                    autoFocus
                    value={taskSearch}
                    onChange={(e) => setTaskSearch(e.target.value)}
                    placeholder="Rechercher une tâche…"
                    className="h-8"
                  />
                </div>
                <div className="max-h-64 overflow-y-auto p-1">
                  <button
                    onClick={() => { setTaskId(""); setTaskOpen(false); }}
                    className="flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-sm hover:bg-accent/10"
                  >
                    {!taskId && <Check className="h-3.5 w-3.5 text-accent" />}
                    <span className={taskId ? "pl-5" : ""}>Sans tâche</span>
                  </button>
                  {searchedTasks.length === 0 ? (
                    <p className="px-2 py-3 text-xs text-muted-foreground">Aucune tâche trouvée</p>
                  ) : (
                    searchedTasks.map((t: any) => (
                      <div key={t.id} className="group flex items-center gap-1 rounded px-2 py-1.5 hover:bg-accent/10">
                        <button
                          onClick={() => { setTaskId(t.id); setTaskOpen(false); }}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left text-sm"
                        >
                          {taskId === t.id ? <Check className="h-3.5 w-3.5 shrink-0 text-accent" /> : <span className="w-3.5 shrink-0" />}
                          <span className="truncate">{t.title}</span>
                        </button>
                        <button
                          title="Marquer terminée"
                          onClick={() => markTaskDone(t.id)}
                          className="shrink-0 text-muted-foreground opacity-0 transition-opacity hover:text-green-600 group-hover:opacity-100"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </PopoverContent>
            </Popover>
            <Input
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Libellé (optionnel)"
            />
          </>
        )}

        <div className="flex gap-2">
          {running ? (
            <>
              <Button variant="outline" size="sm" className="flex-1" onClick={togglePause}>
                {running.paused ? <Play className="h-4 w-4 mr-1" /> : <Pause className="h-4 w-4 mr-1" />}
                {running.paused ? "Reprendre" : "Pause"}
              </Button>
              <Button size="sm" className="flex-1" onClick={stop}>
                <Square className="h-4 w-4 mr-1" /> Stop
              </Button>
            </>
          ) : (
            <Button size="sm" className="w-full" onClick={start}>
              <Play className="h-4 w-4 mr-1" /> Démarrer
            </Button>
          )}
        </div>

        <div className="flex items-center gap-3 text-xs text-muted-foreground border-t border-border/60 pt-2">
          <Link to="/crm" className="hover:text-accent">Clients</Link>
          <Link to="/projects" className="hover:text-accent">Projets</Link>
          <Link to="/tasks" search={{ task: undefined }} className="hover:text-accent">Tâches</Link>
        </div>
      </div>
    </div>
  );
}