import { createFileRoute } from "@tanstack/react-router";
import { sendAndRecordReminder, settingsForInvoice } from "@/lib/invoice-reminder-rules";

export const Route = createFileRoute("/api/public/hooks/invoice-reminders")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization")?.replace("Bearer ", "");
        const apikey = request.headers.get("apikey") ?? auth;
        if (!apikey || apikey !== process.env.SUPABASE_PUBLISHABLE_KEY) {
          return new Response("Unauthorized", { status: 401 });
        }

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const today = new Date().toISOString().slice(0, 10);

        const { data: settings, error: configError } = await supabaseAdmin
          .from("billing_settings")
          .select("user_id, reminders_enabled, reminder_first_delay_days, reminder_interval_days, reminder_max_count");
        if (configError) return Response.json({ error: "Lecture des réglages impossible" }, { status: 500 });
        if (!settings?.length) return Response.json({ sent: 0, disabled: true });

        const { data: overdue, error: invoiceError } = await supabaseAdmin
          .from("invoices")
          .select("id, number, total, due_date, status, created_by, reminder_count, last_reminder_at, client:clients(name, primary_contact_email)")
          .in("status", ["sent", "viewed", "overdue", "pending"])
          .eq("kind", "invoice")
          .lt("due_date", today)
          .not("due_date", "is", null);

        if (invoiceError) return Response.json({ error: "Lecture des factures impossible" }, { status: 500 });
        if (!overdue || overdue.length === 0) return Response.json({ sent: 0 });

        const { sendMail } = await import("@/lib/mailer.server");
        const euros = (n: number) =>
          new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);

        let sent = 0;
        for (const inv of overdue) {
          const cfg = settingsForInvoice(inv.created_by, settings);
          if (!cfg) continue;
          const to = inv.client?.primary_contact_email;
          if (!to) continue;
          const daysLate = Math.max(
            0,
            Math.floor((Date.now() - new Date(inv.due_date ?? today).getTime()) / 86400000),
          );
          try {
            const didSend = await sendAndRecordReminder(inv, cfg, () => sendMail({
              to,
              subject: `Relance amiable — facture ${inv.number}`,
              replyTo: "laurent@gaglain.fr",
              html: `
                <div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111">
                  <h2 style="font-weight:500">Bonjour ${inv.client?.name ?? ""},</h2>
                  <p>La facture <strong>${inv.number}</strong> d'un montant de
                    <strong>${euros(Number(inv.total))}</strong> était due le
                    ${new Date(inv.due_date ?? today).toLocaleDateString("fr-FR")}
                    (${daysLate} jour${daysLate > 1 ? "s" : ""} de retard).</p>
                  <p>Merci de bien vouloir procéder au règlement. Répondez à cet email si un souci se présente.</p>
                  <p style="margin-top:24px">— Laurent, Studio Gaglain</p>
                </div>
              `,
            }), async (history) => {
              const { data: recorded, error } = await supabaseAdmin.from("invoices")
                .update({ status: "overdue", ...history }).eq("id", inv.id)
                .eq("status", inv.status).eq("kind", "invoice")
                .select("id").maybeSingle();
              if (error) throw error;
              if (!recorded) throw new Error("La facture a changé pendant l’envoi ; son nouvel état est conservé.");
            });
            if (didSend) sent++;
          } catch (e) {
            console.error("Reminder failed for", inv.number, e);
          }
        }
        return Response.json({ sent, checked: overdue.length });
      },
    },
  },
});
