import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";

const bodySchema = z.object({ leadId: z.string().uuid() });

export const Route = createFileRoute("/api/public/notify-new-lead")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        let parsed;
        try {
          parsed = bodySchema.parse(await request.json());
        } catch {
          return new Response("Bad request", { status: 400 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

        // Verify the lead exists and was created recently (anti-spam)
        const { data: lead } = await supabaseAdmin
          .from("leads")
          .select("id, full_name, message, created_at")
          .eq("id", parsed.leadId)
          .maybeSingle();
        if (!lead) return new Response("Not found", { status: 404 });

        const ageMs = Date.now() - new Date(lead.created_at).getTime();
        if (ageMs > 5 * 60 * 1000) {
          return new Response("Expired", { status: 410 });
        }

        // Collect FCM tokens of admins who opted in to lead notifications
        const { data: admins } = await supabaseAdmin
          .from("user_roles")
          .select("user_id")
          .eq("role", "admin");
        const adminIds = (admins ?? []).map((a) => a.user_id);
        if (adminIds.length === 0) return Response.json({ sent: 0 });

        // Filter out admins who disabled the "lead" notification kind.
        // Missing row = default enabled (true).
        const { data: prefs } = await supabaseAdmin
          .from("notification_preferences")
          .select("user_id, notify_lead")
          .in("user_id", adminIds);
        const disabled = new Set(
          (prefs ?? []).filter((p) => p.notify_lead === false).map((p) => p.user_id),
        );
        const optedIn = adminIds.filter((id) => !disabled.has(id));
        if (optedIn.length === 0) return Response.json({ sent: 0 });

        const { data: subs } = await supabaseAdmin
          .from("push_subscriptions")
          .select("token")
          .in("user_id", optedIn);
        const tokens = (subs ?? []).map((s) => s.token);

        const { sendPushToTokens } = await import("@/lib/fcm.server");
        const result = await sendPushToTokens(tokens, {
          title: `Nouveau contact : ${lead.full_name}`,
          body: (lead.message || "").slice(0, 140),
          link: "/crm",
        });

        if (result.invalidTokens.length > 0) {
          await supabaseAdmin
            .from("push_subscriptions")
            .delete()
            .in("token", result.invalidTokens);
        }

        return Response.json({ sent: result.sent });
      },
    },
  },
});