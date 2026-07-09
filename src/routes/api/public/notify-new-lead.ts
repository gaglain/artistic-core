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
          .select("id, full_name, email, message, created_at")
          .eq("id", parsed.leadId)
          .maybeSingle();
        if (!lead) return new Response("Not found", { status: 404 });

        const ageMs = Date.now() - new Date(lead.created_at).getTime();
        if (ageMs > 5 * 60 * 1000) {
          return new Response("Expired", { status: 410 });
        }

        // Fire-and-forget acknowledgment email to the lead
        if (lead.email) {
          try {
            const { sendMail } = await import("@/lib/mailer.server");
            const safeName = (lead.full_name || "").replace(/[<>]/g, "");
            const safeMsg = (lead.message || "").replace(/[<>]/g, "");
            await sendMail({
              to: lead.email,
              subject: "Bien reçu — Studio Gaglain",
              replyTo: "laurent@gaglain.fr",
              html: `
                <div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111">
                  <h2 style="font-weight:500;margin:0 0 16px">Bonjour ${safeName},</h2>
                  <p>Merci pour votre message. Je l'ai bien reçu et je reviens vers vous sous 48 heures ouvrées.</p>
                  <p style="color:#666;font-size:14px;margin-top:24px">Pour rappel, votre message :</p>
                  <blockquote style="border-left:3px solid #ddd;padding:8px 16px;color:#444;font-size:14px;white-space:pre-wrap">${safeMsg}</blockquote>
                  <p style="margin-top:32px">À très vite,<br/>Laurent — Studio Gaglain</p>
                </div>
              `,
            });
          } catch (e) {
            console.error("Lead ack email failed:", e);
          }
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