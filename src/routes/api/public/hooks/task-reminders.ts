import { createFileRoute } from "@tanstack/react-router";

// Rappels d'échéance des tâches : notification in-app + push PWA.
// Appelé par pg_cron (toutes les heures).
export const Route = createFileRoute("/api/public/hooks/task-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization")?.replace("Bearer ", "");
        const apikey = request.headers.get("apikey") ?? auth;
        if (!apikey || apikey !== process.env.SUPABASE_PUBLISHABLE_KEY) {
          return new Response("Unauthorized", { status: 401 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const now = Date.now();
        const horizon = new Date(now + 36 * 3600 * 1000).toISOString();

        const { data: tasks, error } = await supabaseAdmin
          .from("tasks")
          .select("id, title, due_date, status, assignee_id, created_by")
          .not("due_date", "is", null)
          .lte("due_date", horizon)
          .neq("status", "done");
        if (error) return Response.json({ error: error.message }, { status: 500 });
        if (!tasks || tasks.length === 0) return Response.json({ sent: 0, checked: 0 });

        const { data: admins } = await supabaseAdmin
          .from("user_roles")
          .select("user_id")
          .eq("role", "admin");
        const adminIds = (admins ?? []).map((a) => a.user_id);

        const { data: existing } = await supabaseAdmin
          .from("notifications")
          .select("link, kind")
          .in("kind", ["task_due_soon", "task_due"]);
        const already = new Set((existing ?? []).map((n) => `${n.kind}|${n.link ?? ""}`));

        const { sendPushToTokens } = await import("@/lib/fcm.server");

        let sent = 0;
        for (const t of tasks as any[]) {
          const dueTs = new Date(t.due_date).getTime();
          const hoursLeft = (dueTs - now) / 3600000;
          const kind = hoursLeft > 6 ? "task_due_soon" : "task_due";
          const link = `/tasks?task=${t.id}`;
          if (already.has(`${kind}|${link}`)) continue;

          const recipients: string[] = t.assignee_id
            ? [t.assignee_id]
            : t.created_by
              ? [t.created_by]
              : adminIds;
          if (recipients.length === 0) continue;

          const dueLabel = new Date(t.due_date).toLocaleString("fr-FR", {
            dateStyle: "short",
            timeStyle: "short",
          });
          const title =
            kind === "task_due_soon"
              ? `Échéance proche : ${t.title}`
              : hoursLeft < 0
                ? `Tâche en retard : ${t.title}`
                : `Échéance aujourd'hui : ${t.title}`;
          const body = `À rendre le ${dueLabel}`;

          await supabaseAdmin.from("notifications").insert(
            recipients.map((uid) => ({ user_id: uid, title, body, link, kind })),
          );
          already.add(`${kind}|${link}`);

          const { data: subs } = await supabaseAdmin
            .from("push_subscriptions")
            .select("token")
            .in("user_id", recipients);
          const tokens = (subs ?? []).map((s) => s.token);
          if (tokens.length === 0) continue;

          try {
            const result = await sendPushToTokens(tokens, { title, body, link });
            sent += result.sent;
            if (result.invalidTokens.length > 0) {
              await supabaseAdmin
                .from("push_subscriptions")
                .delete()
                .in("token", result.invalidTokens);
            }
          } catch (e) {
            console.error("Push échéance tâche échoué", t.id, e);
          }
        }

        return Response.json({ sent, checked: tasks.length });
      },
    },
  },
});
