import { createFileRoute } from "@tanstack/react-router";

// Envoie les notifications in-app non encore poussées vers les appareils (FCM)
// avec le nombre de non-lus → pastille rouge sur l'icône PWA même app fermée.
// Appelé par un déclencheur à la création d'une notification (événementiel),
// avec un balayage de secours horaire pour les envois manqués.
export const Route = createFileRoute("/api/public/hooks/badge-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization")?.replace("Bearer ", "");
        const apikey = request.headers.get("apikey") ?? auth;
        if (!apikey || apikey !== process.env.SUPABASE_PUBLISHABLE_KEY) {
          return new Response("Unauthorized", { status: 401 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        const { data: pending, error } = await supabaseAdmin
          .from("notifications")
          .select("id, user_id, title, body, link, created_at")
          .is("pushed_at", null)
          .eq("is_read", false)
          .order("created_at", { ascending: true })
          .limit(200);
        if (error) return Response.json({ error: error.message }, { status: 500 });
        if (!pending || pending.length === 0) return Response.json({ sent: 0, pending: 0 });

        // Réserve les notifications avant l'envoi : deux appels simultanés
        // (deux créations rapprochées) ne poussent jamais la même notification.
        const { data: claimed, error: claimError } = await supabaseAdmin
          .from("notifications")
          .update({ pushed_at: new Date().toISOString() })
          .in(
            "id",
            pending.map((n) => n.id),
          )
          .is("pushed_at", null)
          .select("id");
        if (claimError) return Response.json({ error: claimError.message }, { status: 500 });
        const claimedIds = new Set((claimed ?? []).map((c) => c.id));

        const byUser = new Map<string, typeof pending>();
        for (const n of pending) {
          if (!claimedIds.has(n.id)) continue;
          const list = byUser.get(n.user_id) ?? [];
          list.push(n);
          byUser.set(n.user_id, list);
        }
        if (byUser.size === 0) return Response.json({ sent: 0, pending: 0 });

        const { sendPushToUsers } = await import("@/lib/fcm.server");

        let sent = 0;
        for (const [userId, items] of byUser) {
          const latest = items[items.length - 1];
          const title =
            items.length > 1 ? `${items.length} nouvelles notifications` : latest.title;
          const body = items.length > 1 ? latest.title : (latest.body ?? "");
          try {
            const res = await sendPushToUsers([userId], {
              title,
              body,
              link: latest.link ?? "/dashboard",
            });
            sent += res.sent;
          } catch (e) {
            console.error("badge-sync push failed", userId, e);
          }
        }

        return Response.json({ sent, pending: claimedIds.size });
      },
    },
  },
});
