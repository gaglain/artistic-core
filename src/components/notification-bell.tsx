import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Mail, ListChecks, CalendarClock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";
import { setAppBadge } from "@/lib/app-badge";

const ICONS: Record<string, any> = { email: Mail, task: ListChecks, meeting: CalendarClock };

export function NotificationBell() {
  const qc = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: ["notifications"],
    queryFn: async () => {
      const { data } = await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(30);
      return data ?? [];
    },
    refetchInterval: 30_000,
  });

  useEffect(() => {
    const ch = supabase
      .channel("notif-live")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications" }, () => {
        qc.invalidateQueries({ queryKey: ["notifications"] });
      })
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [qc]);

  const unread = data.filter((n: any) => !n.is_read).length;

  // Force la pastille rouge sur l'icône (iOS / Android / desktop) selon les non-lus.
  useEffect(() => {
    setAppBadge(unread);
  }, [unread]);

  async function markAllRead() {
    await supabase.from("notifications").update({ is_read: true }).eq("is_read", false);
    qc.invalidateQueries({ queryKey: ["notifications"] });
  }
  async function markOne(id: string) {
    await supabase.from("notifications").update({ is_read: true }).eq("id", id);
    qc.invalidateQueries({ queryKey: ["notifications"] });
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative">
          <Bell className="h-4 w-4" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 rounded-full bg-accent text-[10px] font-medium text-accent-foreground flex items-center justify-center px-1">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/60">
          <div className="font-serif text-lg">Notifications</div>
          {unread > 0 && (
            <Button variant="ghost" size="sm" onClick={markAllRead} className="text-xs">
              <CheckCheck className="h-3.5 w-3.5 mr-1" /> Tout marquer lu
            </Button>
          )}
        </div>
        <div className="max-h-[420px] overflow-y-auto">
          {data.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Aucune notification.</div>
          ) : (
            data.map((n: any) => {
              const Icon = ICONS[n.kind] ?? Bell;
              return (
                <Link
                  key={n.id}
                  to={n.link || "/dashboard"}
                  onClick={() => markOne(n.id)}
                  className={`flex gap-3 px-4 py-3 border-b border-border/40 hover:bg-secondary/50 transition-colors ${!n.is_read ? "bg-accent/5" : ""}`}
                >
                  <Icon className="h-4 w-4 mt-0.5 text-accent shrink-0" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-medium truncate">{n.title}</div>
                    {n.body && <div className="text-xs text-muted-foreground truncate">{n.body}</div>}
                    <div className="text-[10px] text-muted-foreground mt-1">
                      {new Date(n.created_at).toLocaleString("fr-FR")}
                    </div>
                  </div>
                  {!n.is_read && <span className="w-2 h-2 rounded-full bg-accent mt-2 shrink-0" />}
                </Link>
              );
            })
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}