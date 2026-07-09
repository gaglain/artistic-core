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
    const { data: isAdmin } = await context.supabase.rpc("has_role", {
      _user_id: context.userId,
      _role: "admin",
    });
    if (!isAdmin) throw new Error("Réservé aux administrateurs.");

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