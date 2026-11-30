import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const sendTestEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ to: z.string().email() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    // Admin only
    const { data: adminRow } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .eq("role", "admin")
      .maybeSingle();
    if (!adminRow) throw new Error("Réservé aux administrateurs.");

    const { sendMail } = await import("@/lib/mailer.server");
    await sendMail({
      to: data.to,
      subject: "Test — Studio OS",
      html: `
        <div style="font-family:Georgia,serif;max-width:560px;margin:0 auto;padding:32px;background:#faf7f2;color:#1a1a1a">
          <h1 style="font-size:24px;margin:0 0 16px">Ça marche 🎉</h1>
          <p style="font-size:15px;line-height:1.6">
            Cet email a été envoyé depuis <strong>laurent@gaglain.fr</strong> via l'SMTP Infomaniak
            directement depuis Studio OS.
          </p>
          <p style="font-size:13px;color:#777;margin-top:32px">Envoyé le ${new Date().toLocaleString("fr-FR")}</p>
        </div>
      `,
    });
    return { ok: true };
  });

const euros = (n: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(n);

async function assertStaff(context: any) {
  const { data: rows } = await context.supabase
    .from("user_roles")
    .select("role")
    .eq("user_id", context.userId)
    .in("role", ["admin", "collaborator", "accountant"])
    .limit(1);
  if (!rows || rows.length === 0) throw new Error("Réservé à l'équipe.");
}

export const deleteInboundEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ inboundId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await assertStaff(context);
    const { data: mail, error } = await context.supabase.from("inbound_emails")
      .select("id, message_id, deleted_at, mailbox_folder").eq("id", data.inboundId).maybeSingle();
    if (error) throw new Error(error.message);
    if (!mail) throw new Error("Email introuvable.");
    if (mail.deleted_at) return { ok: true };
    const { deletionMessageId } = await import("@/lib/mail-delete-rules");
    const id = deletionMessageId(mail.message_id);
    const { moveMailToTrash } = await import("@/lib/mail-delete.server");
    await moveMailToTrash(id, mail.mailbox_folder);
    const { error: saveError } = await context.supabase.from("inbound_emails")
      .update({ deleted_at: new Date().toISOString(), is_read: true }).eq("id", mail.id);
    if (saveError) throw new Error("Email déplacé dans la corbeille principale, mais la mise à jour de l’app a échoué. Réessayez pour terminer la synchronisation.");
    return { ok: true };
  });

// ─── Envoi facture / devis au client ────────────────────────────────────────
export const sendInvoiceEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ invoiceId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertStaff(context);
    const { data: inv, error } = await context.supabase
      .from("invoices")
      .select("id, number, kind, status, total, currency, due_date, client:clients(name, primary_contact_email)")
      .eq("id", data.invoiceId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!inv) throw new Error("Facture introuvable.");
    const client = (inv as any).client;
    const to = client?.primary_contact_email;
    if (!to) throw new Error("Le client n'a pas d'email principal.");

    const label = inv.kind === "quote" ? "Devis" : inv.kind === "deposit" ? "Acompte" : "Facture";
    const due = inv.due_date ? new Date(inv.due_date).toLocaleDateString("fr-FR") : "—";

    const { sendMail } = await import("@/lib/mailer.server");
    await sendMail({
      to,
      subject: `${label} ${inv.number} — Studio Gaglain`,
      replyTo: "laurent@gaglain.fr",
      html: `
        <div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111">
          <h2 style="font-weight:500;margin:0 0 16px">Bonjour ${client?.name ?? ""},</h2>
          <p>Voici votre ${label.toLowerCase()} <strong>${inv.number}</strong>.</p>
          <table style="border-collapse:collapse;margin:16px 0;font-size:14px">
            <tr><td style="padding:6px 12px 6px 0;color:#666">Type</td><td>${label}</td></tr>
            <tr><td style="padding:6px 12px 6px 0;color:#666">Numéro</td><td>${inv.number}</td></tr>
            <tr><td style="padding:6px 12px 6px 0;color:#666">Montant</td><td><strong>${euros(Number(inv.total))}</strong></td></tr>
            <tr><td style="padding:6px 12px 6px 0;color:#666">Échéance</td><td>${due}</td></tr>
          </table>
          <p style="font-size:13px;color:#666">Répondez simplement à cet email pour toute question.</p>
          <p style="margin-top:24px">— Laurent, Studio Gaglain</p>
        </div>
      `,
    });

    if (inv.status === "draft") {
      await context.supabase.from("invoices").update({ status: "sent" }).eq("id", inv.id);
    }
    return { ok: true };
  });

// ─── Marquer une facture payée + notifier les admins ────────────────────────
export const markInvoicePaid = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ invoiceId: z.string().uuid() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertStaff(context);
    const { data: inv, error } = await context.supabase
      .from("invoices")
      .update({ status: "paid", paid_at: new Date().toISOString() })
      .eq("id", data.invoiceId)
      .select("number, total, client:clients(name)")
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!inv) throw new Error("Facture introuvable.");

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: admins } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin");
    const adminIds = (admins ?? []).map((a: any) => a.user_id);
    if (adminIds.length > 0) {
      const { data: profiles } = await supabaseAdmin
        .from("profiles")
        .select("email")
        .in("id", adminIds);
      const emails = (profiles ?? []).map((p: any) => p.email).filter(Boolean);
      if (emails.length > 0) {
        try {
          const { sendMail } = await import("@/lib/mailer.server");
          await sendMail({
            to: emails,
            subject: `Paiement reçu : ${inv.number}`,
            html: `
              <div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#111">
                <h2 style="font-weight:500;margin:0 0 12px">Paiement encaissé 💰</h2>
                <p><strong>${inv.number}</strong> · ${(inv as any).client?.name ?? "—"}</p>
                <p style="font-size:20px"><strong>${euros(Number(inv.total))}</strong></p>
              </div>
            `,
          });
        } catch (e) {
          console.error("Admin paid notif failed:", e);
        }
      }
    }
    return { ok: true };
  });

// Send a new message from the configured Infomaniak mailbox.
export const sendMailboxEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({
    to: z.string().trim().email(), subject: z.string().trim().min(1).max(500),
    message: z.string().trim().min(1).max(100000), isHtml: z.boolean().optional(),
    clientId: z.string().uuid().nullable(), projectId: z.string().uuid().nullable(),
    attachments: z.array(z.object({ filename: z.string().min(1).max(200), contentBase64: z.string().min(1), contentType: z.string().optional() })).max(10).optional(),
  }).parse(input))
  .handler(async ({ data, context }) => {
    await assertStaff(context);
    if (data.projectId) {
      const { data: project, error } = await context.supabase.from("projects").select("id, client_id").eq("id", data.projectId).maybeSingle();
      if (error || !project || (data.clientId && project.client_id !== data.clientId)) throw new Error("Projet invalide pour ce client.");
    }
    const { sendMail } = await import("@/lib/mailer.server");
    const result = await sendMail({ to: data.to, subject: data.subject, html: sanitizeHtml(data.message), attachments: data.attachments, clientId:data.clientId, projectId:data.projectId });
    const { error } = await context.supabase.from("messages").insert({
      body: `Email envoyé à ${data.to} — ${data.subject}\n${data.message.replace(/<[^>]+>/g, "")}`,
      client_id: data.clientId, project_id: data.projectId, sender_id: context.userId, kind: "email",
    });
    return { ok: true, ...result };
  });

// ─── Réponse depuis l'inbox ─────────────────────────────────────────────────
export const replyInboundEmail = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        inboundId: z.string().uuid(),
        message: z.string().trim().min(1).max(100000),
        isHtml: z.boolean().optional(),
        attachments: z
          .array(
            z.object({
              filename: z.string().min(1).max(200),
              contentBase64: z.string().min(1),
              contentType: z.string().optional(),
            }),
          )
          .max(10)
          .optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertStaff(context);
    const { data: mail, error } = await context.supabase
      .from("inbound_emails")
      .select("from_email, from_name, to_email, direction, message_id, reference_ids, subject, body_text, client_id, project_id")
      .eq("id", data.inboundId)
      .maybeSingle();
    if (error) throw new Error(error.message);
    if (!mail) throw new Error("Email introuvable.");

    const subject = mail.subject?.startsWith("Re:")
      ? mail.subject
      : `Re: ${mail.subject ?? "(sans sujet)"}`;
    const quoted = (mail.body_text ?? "")
      .split("\n")
      .map((l) => `> ${l}`)
      .join("\n");
    const bodyBlock = data.isHtml
      ? sanitizeHtml(data.message)
      : `<div style="white-space:pre-wrap">${escapeHtml(data.message)}</div>`;

    const { sendMail } = await import("@/lib/mailer.server");
    const result = await sendMail({
      to: mail.direction === "outbound" ? mail.to_email || mail.from_email : mail.from_email,
      ...(mail.message_id?.startsWith("<") ? { inReplyTo: mail.message_id } : {}),
      references: [...mail.reference_ids, ...(mail.message_id?.startsWith("<") ? [mail.message_id] : [])],
      clientId: mail.client_id, projectId: mail.project_id,
      subject,
      replyTo: "laurent@gaglain.fr",
      attachments: data.attachments,
      html: `
        <div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:560px;margin:0 auto;padding:24px;color:#111">
          ${bodyBlock}
          <p style="margin-top:24px">— Laurent, Studio Gaglain</p>
          <hr style="border:none;border-top:1px solid #eee;margin:24px 0"/>
          <div style="color:#888;font-size:12px;white-space:pre-wrap">Le ${escapeHtml(mail.from_name || mail.from_email)} a écrit :\n${escapeHtml(quoted)}</div>
        </div>
      `,
    });
    await context.supabase.from("messages").insert({
      body: `Réponse email à ${mail.from_email} — ${subject}\n${data.message.replace(/<[^>]+>/g, "")}`,
      client_id: mail.client_id, project_id: mail.project_id, sender_id: context.userId, kind: "email",
    });
    return { ok: true, ...result };
  });

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Very small allowlist sanitizer for reply HTML coming from the rich editor.
function sanitizeHtml(html: string): string {
  // Strip scripts/styles and on* handlers, javascript: urls.
  let out = html
    .replace(/<\/(?:script|style)>/gi, "")
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/ on[a-z]+="[^"]*"/gi, "")
    .replace(/ on[a-z]+='[^']*'/gi, "")
    .replace(/javascript:/gi, "");
  return out;
}