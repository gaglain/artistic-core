import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Bell,
  CheckCheck,
  Check,
  Mail,
  ListChecks,
  CalendarClock,
  FileCheck2,
  Receipt,
  UserPlus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

type Notification = {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  kind: string | null;
  is_read: boolean;
  created_at: string;
};

const FILTERS: { key: string; label: string; kinds: string[] }[] = [
  { key: "all", label: "Toutes", kinds: [] },
  { key: "validation", label: "Validation", kinds: ["validation"] },
  { key: "invoice", label: "Factures", kinds: ["invoice"] },
  { key: "lead", label: "Leads", kinds: ["lead"] },
  { key: "other", label: "Autres", kinds: ["email", "task", "meeting"] },
];

const KIND_META: Record<string, { icon: any; label: string; color: string }> = {
  validation: { icon: FileCheck2, label: "Validation", color: "text-accent" },
  invoice: { icon: Receipt, label: "Facture", color: "text-emerald-500" },
  lead: { icon: UserPlus, label: "Lead", color: "text-blue-500" },
  email: { icon: Mail, label: "Email", color: "text-muted-foreground" },
  task: { icon: ListChecks, label: "Tâche", color: "text-muted-foreground" },
  meeting: { icon: CalendarClock, label: "Réunion", color: "text-muted-foreground" },
};

export const Route = createFileRoute("/_authenticated/notifications")({
  head: () => ({ meta: [{ title: "Notifications — Studio OS" }] }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<string>("all");
  const [onlyUnread, setOnlyUnread] = useState(false);

  const { data = [], isLoading } = useQuery({
    queryKey: ["notifications", "all"],
    queryFn: async () => {
      const { data } = await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(200);
      return (data ?? []) as Notification[];
    },
  });

  useEffect(() => {
    const ch = supabase
      .channel("notif-center-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "notifications" },
        () => qc.invalidateQueries({ queryKey: ["notifications"] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [qc]);

  const filtered = useMemo(() => {
    const f = FILTERS.find((x) => x.key === filter) ?? FILTERS[0];
    let out = data;
    if (f.kinds.length > 0) out = out.filter((n) => f.kinds.includes(n.kind ?? ""));
    if (onlyUnread) out = out.filter((n) => !n.is_read);
    return out;
  }, [data, filter, onlyUnread]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: 0 };
    for (const n of data) if (!n.is_read) c.all++;
    for (const f of FILTERS) {
      if (f.key === "all") continue;
      c[f.key] = data.filter(
        (n) => !n.is_read && f.kinds.includes(n.kind ?? ""),
      ).length;
    }
    return c;
  }, [data]);

  async function markOne(id: string, read = true) {
    await supabase.from("notifications").update({ is_read: read }).eq("id", id);
    qc.invalidateQueries({ queryKey: ["notifications"] });
  }
  async function markAll() {
    const ids = filtered.filter((n) => !n.is_read).map((n) => n.id);
    if (ids.length === 0) return;
    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .in("id", ids);
    if (error) return toast.error(error.message);
    toast.success(`${ids.length} notification(s) marquée(s) lue(s).`);
    qc.invalidateQueries({ queryKey: ["notifications"] });
  }
  async function removeOne(id: string) {
    await supabase.from("notifications").delete().eq("id", id);
    qc.invalidateQueries({ queryKey: ["notifications"] });
  }

  return (
    <div className="p-8 max-w-5xl">
      <p className="text-xs uppercase tracking-widest text-accent mb-1">Alertes</p>
      <h1 className="font-serif text-4xl mb-8">Notifications</h1>

      <div className="flex flex-wrap items-center gap-2 mb-6">
        {FILTERS.map((f) => {
          const active = filter === f.key;
          const c = counts[f.key] ?? 0;
          return (
            <button
              key={f.key}
              onClick={() => setFilter(f.key)}
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs border transition-colors ${
                active
                  ? "bg-accent text-accent-foreground border-accent"
                  : "bg-transparent border-border/60 hover:bg-secondary/60"
              }`}
            >
              {f.label}
              {c > 0 && (
                <span
                  className={`inline-flex items-center justify-center min-w-4 h-4 px-1 rounded-full text-[10px] ${
                    active ? "bg-accent-foreground/20" : "bg-accent/20 text-accent"
                  }`}
                >
                  {c}
                </span>
              )}
            </button>
          );
        })}

        <div className="flex-1" />

        <Button
          variant="ghost"
          size="sm"
          onClick={() => setOnlyUnread((v) => !v)}
          className="text-xs"
        >
          {onlyUnread ? "Toutes" : "Non lues uniquement"}
        </Button>
        <Button variant="outline" size="sm" onClick={markAll} className="text-xs">
          <CheckCheck className="h-3.5 w-3.5 mr-1" /> Tout marquer lu
        </Button>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-10 text-center text-sm text-muted-foreground">Chargement…</div>
          ) : filtered.length === 0 ? (
            <div className="p-10 text-center text-sm text-muted-foreground">
              <Bell className="h-6 w-6 mx-auto mb-3 opacity-40" />
              Aucune notification ici.
            </div>
          ) : (
            <ul className="divide-y divide-border/60">
              {filtered.map((n) => {
                const meta = KIND_META[n.kind ?? ""] ?? {
                  icon: Bell,
                  label: "Notif",
                  color: "text-muted-foreground",
                };
                const Icon = meta.icon;
                return (
                  <li
                    key={n.id}
                    className={`group flex items-start gap-3 px-4 py-3 transition-colors ${
                      !n.is_read ? "bg-accent/5" : ""
                    }`}
                  >
                    <Icon className={`h-4 w-4 mt-1 shrink-0 ${meta.color}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                          {meta.label}
                        </Badge>
                        {!n.is_read && (
                          <span className="w-1.5 h-1.5 rounded-full bg-accent" aria-label="Non lue" />
                        )}
                        <span className="text-[10px] text-muted-foreground">
                          {new Date(n.created_at).toLocaleString("fr-FR")}
                        </span>
                      </div>
                      <div className="text-sm font-medium mt-1">
                        {n.link ? (
                          <Link
                            to={n.link}
                            onClick={() => !n.is_read && markOne(n.id, true)}
                            className="hover:underline"
                          >
                            {n.title}
                          </Link>
                        ) : (
                          n.title
                        )}
                      </div>
                      {n.body && (
                        <div className="text-xs text-muted-foreground mt-0.5">{n.body}</div>
                      )}
                    </div>
                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      {!n.is_read ? (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => markOne(n.id, true)}
                          title="Marquer comme lue"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </Button>
                      ) : (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-7 w-7"
                          onClick={() => markOne(n.id, false)}
                          title="Marquer comme non lue"
                        >
                          <Bell className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7 text-muted-foreground hover:text-destructive"
                        onClick={() => removeOne(n.id)}
                        title="Supprimer"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}