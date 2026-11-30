import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";

export function InboxBell() {
  const qc = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: ["inbox-recent"],
    queryFn: async () => {
      const { data } = await (supabase as any)
        .from("inbound_emails")
        .select("id, subject, from_name, from_email, received_at, is_read, is_archived")
        .eq("is_archived", false)
        .eq("direction", "inbound")
        .is("deleted_at", null)
        .order("received_at", { ascending: false })
        .limit(15);
      return data ?? [];
    },
    refetchInterval: 30_000,
  });

  useEffect(() => {
    const ch = supabase
      .channel("inbox-bell-live")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "inbound_emails" },
        () => qc.invalidateQueries({ queryKey: ["inbox-recent"] }),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(ch);
    };
  }, [qc]);

  const unread = data.filter((m: any) => !m.is_read).length;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label="Boîte de réception">
          <Mail className="h-4 w-4" />
          {unread > 0 && (
            <span className="absolute -top-0.5 -right-0.5 h-4 min-w-4 rounded-full bg-accent text-[10px] font-medium text-accent-foreground flex items-center justify-center px-1">
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-96 p-0">
        <div className="flex items-center justify-between px-4 py-3 border-b border-border/60">
          <div className="font-serif text-lg">Emails</div>
          <Link
            to="/inbox"
            className="text-xs text-accent hover:underline"
          >
            Voir tout
          </Link>
        </div>
        <div className="max-h-[420px] overflow-y-auto">
          {data.length === 0 ? (
            <div className="p-8 text-center text-sm text-muted-foreground">Aucun email.</div>
          ) : (
            data.map((m: any) => (
              <Link
                key={m.id}
                to="/inbox"
                className={`flex gap-3 px-4 py-3 border-b border-border/40 hover:bg-secondary/50 transition-colors ${!m.is_read ? "bg-accent/5" : ""}`}
              >
                <Mail className="h-4 w-4 mt-0.5 text-accent shrink-0" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium truncate">
                    {m.subject || "(sans sujet)"}
                  </div>
                  <div className="text-xs text-muted-foreground truncate">
                    {m.from_name || m.from_email || "—"}
                  </div>
                  <div className="text-[10px] text-muted-foreground mt-1">
                    {m.received_at ? new Date(m.received_at).toLocaleString("fr-FR") : ""}
                  </div>
                </div>
                {!m.is_read && <span className="w-2 h-2 rounded-full bg-accent mt-2 shrink-0" />}
              </Link>
            ))
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}