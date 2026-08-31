import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery, queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ArrowUpRight, Briefcase, ListTodo, TrendingUp, Users } from "lucide-react";
import { Suspense } from "react";
import { Link } from "@tanstack/react-router";

const kpisQuery = queryOptions({
  queryKey: ["dashboard-kpis"],
  queryFn: async () => {
    const [clients, projects, tasks, invoices, opportunities] = await Promise.all([
      supabase.from("clients").select("id", { count: "exact", head: true }).eq("status", "active"),
      supabase.from("projects").select("id, status"),
      supabase.from("tasks").select("id, status, due_date"),
      supabase.from("invoices").select("total, status, kind, paid_at, issue_date"),
      supabase.from("opportunities").select("amount, stage"),
    ]);
    const now = new Date();
    return {
      clientsCount: clients.count ?? 0,
      projectsActive: (projects.data ?? []).filter((p: any) => !["archived", "published", "lost"].includes(p.status)).length,
      tasksLate: (tasks.data ?? []).filter((t: any) => t.due_date && new Date(t.due_date) < now && t.status !== "done").length,
      revenueBilled: (invoices.data ?? [])
        .filter((i: any) => i.kind === "invoice" && ["sent", "paid", "viewed"].includes(i.status))
        .reduce((s: number, i: any) => s + Number(i.total || 0), 0),
      revenueCollected: (invoices.data ?? [])
        .filter((i: any) => i.status === "paid")
        .reduce((s: number, i: any) => s + Number(i.total || 0), 0),
      pipeline: (opportunities.data ?? [])
        .filter((o: any) => !["won", "lost"].includes(o.stage))
        .reduce((s: number, o: any) => s + Number(o.amount || 0), 0),
    };
  },
});

const activityQuery = queryOptions({
  queryKey: ["dashboard-activity"],
  queryFn: async () => {
    const { data } = await supabase.from("activity_logs").select("*").order("created_at", { ascending: false }).limit(10);
    return data ?? [];
  },
});

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — Studio OS" }] }),
  loader: async ({ context }) => {
    await Promise.all([context.queryClient.ensureQueryData(kpisQuery), context.queryClient.ensureQueryData(activityQuery)]);
  },
  component: Dashboard,
});

function euros(n: number) {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
}

function Dashboard() {
  return (
    <div className="p-8 max-w-7xl">
      <div className="mb-8">
        <p className="text-xs uppercase tracking-widest text-accent mb-1">Aperçu</p>
        <h1 className="font-serif text-4xl">Bonjour.</h1>
      </div>
      <Suspense fallback={<div className="text-muted-foreground">Chargement…</div>}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}

function DashboardContent() {
  const { data: k } = useSuspenseQuery(kpisQuery);
  const { data: activity } = useSuspenseQuery(activityQuery);

  const cards = [
    { title: "CA facturé", value: euros(k.revenueBilled), icon: TrendingUp, href: "/finance" },
    { title: "CA encaissé", value: euros(k.revenueCollected), icon: TrendingUp, href: "/finance" },
    { title: "Pipeline", value: euros(k.pipeline), icon: Briefcase, href: "/crm" },
    { title: "Clients actifs", value: k.clientsCount, icon: Users, href: "/crm" },
    { title: "Projets en cours", value: k.projectsActive, icon: Briefcase, href: "/projects" },
    { title: "Tâches en retard", value: k.tasksLate, icon: ListTodo, href: "/tasks" },
  ];

  return (
    <>
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
        {cards.map((c) => (
          <Link key={c.title} to={c.href} className="group">
            <Card className="hover:border-accent/50 transition-colors">
              <CardContent className="p-5">
                <div className="flex items-center justify-between text-muted-foreground text-xs uppercase tracking-wider mb-3">
                  <span>{c.title}</span>
                  <c.icon className="h-4 w-4" />
                </div>
                <div className="font-serif text-3xl">{c.value}</div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader><CardTitle className="font-serif">Activité récente</CardTitle></CardHeader>
          <CardContent>
            {activity.length === 0 ? (
              <p className="text-sm text-muted-foreground">Aucune activité pour l'instant.</p>
            ) : (
              <ul className="space-y-3">
                {activity.map((a: any) => (
                  <li key={a.id} className="flex items-start gap-3 text-sm">
                    <ArrowUpRight className="h-4 w-4 text-accent mt-0.5 shrink-0" />
                    <div>
                      <div>{a.action} <span className="text-muted-foreground">— {a.entity_type}</span></div>
                      <div className="text-xs text-muted-foreground">{new Date(a.created_at).toLocaleString("fr-FR")}</div>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="font-serif">Raccourcis</CardTitle></CardHeader>
          <CardContent className="grid grid-cols-2 gap-3 text-sm">
            <Link to="/crm" className="p-4 border border-border/60 rounded-md hover:border-accent transition-colors">+ Nouveau client</Link>
            <Link to="/projects" className="p-4 border border-border/60 rounded-md hover:border-accent transition-colors">+ Nouveau projet</Link>
            <Link to="/tasks" search={{ task: undefined }} className="p-4 border border-border/60 rounded-md hover:border-accent transition-colors">+ Nouvelle tâche</Link>
            <Link to="/finance" search={{ invoice: undefined }} className="p-4 border border-border/60 rounded-md hover:border-accent transition-colors">+ Nouvelle facture</Link>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
