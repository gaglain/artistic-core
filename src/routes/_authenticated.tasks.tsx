import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Plus } from "lucide-react";
import { Suspense, useState } from "react";
import { toast } from "sonner";

const tasksQuery = queryOptions({
  queryKey: ["tasks"],
  queryFn: async () => (await supabase.from("tasks").select("*, project:projects(title)").order("created_at", { ascending: false })).data ?? [],
});
const projectsListQuery = queryOptions({
  queryKey: ["projects-simple"],
  queryFn: async () => (await supabase.from("projects").select("id,title").order("title")).data ?? [],
});

export const Route = createFileRoute("/_authenticated/tasks")({
  head: () => ({ meta: [{ title: "Tâches — Studio OS" }] }),
  loader: async ({ context }) => {
    await Promise.all([context.queryClient.ensureQueryData(tasksQuery), context.queryClient.ensureQueryData(projectsListQuery)]);
  },
  component: TasksPage,
});

const STATUSES = ["todo", "in_progress", "review", "done"];
const STATUS_LABEL: Record<string, string> = { todo: "À faire", in_progress: "En cours", review: "En revue", done: "Terminé" };

function TasksPage() {
  return (
    <div className="p-8 max-w-7xl">
      <div className="flex items-start justify-between mb-8">
        <div>
          <p className="text-xs uppercase tracking-widest text-accent mb-1">Focus</p>
          <h1 className="font-serif text-4xl">Tâches</h1>
        </div>
      </div>
      <Suspense fallback={null}><TasksBoard /></Suspense>
    </div>
  );
}

function TasksBoard() {
  const { data } = useSuspenseQuery(tasksQuery);
  const { data: projects } = useSuspenseQuery(projectsListQuery);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  async function create(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const { error } = await supabase.from("tasks").insert({
      title: String(form.get("title") ?? ""),
      description: String(form.get("description") || "") || null,
      project_id: String(form.get("project_id") || "") || null,
      priority: String(form.get("priority") || "normal"),
      due_date: form.get("due_date") ? new Date(String(form.get("due_date"))).toISOString() : null,
    });
    if (error) return toast.error(error.message);
    toast.success("Tâche créée.");
    setOpen(false);
    qc.invalidateQueries({ queryKey: ["tasks"] });
  }

  async function toggle(t: any) {
    const done = t.status !== "done";
    await supabase.from("tasks").update({
      status: done ? "done" : "todo",
      completed_at: done ? new Date().toISOString() : null,
    }).eq("id", t.id);
    qc.invalidateQueries({ queryKey: ["tasks"] });
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" className="bg-accent hover:bg-accent/90 text-accent-foreground"><Plus className="h-4 w-4 mr-1" /> Nouvelle tâche</Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader><DialogTitle className="font-serif text-2xl">Nouvelle tâche</DialogTitle></DialogHeader>
            <form onSubmit={create} className="space-y-4">
              <div><Label htmlFor="t-title">Titre</Label><Input id="t-title" name="title" required /></div>
              <div><Label htmlFor="t-desc">Description</Label><Textarea id="t-desc" name="description" rows={3} /></div>
              <div>
                <Label htmlFor="t-project">Projet</Label>
                <select name="project_id" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                  <option value="">—</option>
                  {projects.map((p: any) => <option key={p.id} value={p.id}>{p.title}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label htmlFor="t-priority">Priorité</Label>
                  <select name="priority" defaultValue="normal" className="w-full h-9 rounded-md border border-input bg-transparent px-3 text-sm">
                    <option value="low">Basse</option>
                    <option value="normal">Normale</option>
                    <option value="high">Haute</option>
                    <option value="urgent">Urgente</option>
                  </select>
                </div>
                <div><Label htmlFor="t-due">Échéance</Label><Input id="t-due" name="due_date" type="date" /></div>
              </div>
              <Button type="submit" className="w-full bg-accent hover:bg-accent/90 text-accent-foreground">Créer</Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {STATUSES.map((status) => (
          <div key={status} className="bg-secondary/40 rounded-lg p-3 min-h-[320px]">
            <div className="text-xs uppercase tracking-widest text-muted-foreground mb-3">{STATUS_LABEL[status]}</div>
            <div className="space-y-2">
              {data.filter((t: any) => t.status === status).map((t: any) => (
                <div key={t.id} className="p-3 bg-card rounded-md border border-border/60">
                  <div className="flex items-start gap-2">
                    <Checkbox checked={t.status === "done"} onCheckedChange={() => toggle(t)} />
                    <div className="flex-1">
                      <div className={`text-sm ${t.status === "done" ? "line-through text-muted-foreground" : ""}`}>{t.title}</div>
                      <div className="flex items-center gap-2 mt-1 flex-wrap">
                        {t.project?.title && <Badge variant="outline" className="text-xs">{t.project.title}</Badge>}
                        {t.priority && t.priority !== "normal" && <Badge variant="secondary" className="text-xs">{t.priority}</Badge>}
                        {t.due_date && <span className="text-xs text-muted-foreground">{new Date(t.due_date).toLocaleDateString("fr-FR")}</span>}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
