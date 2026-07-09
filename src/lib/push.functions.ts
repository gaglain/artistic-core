import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const saveMyPushToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ token: z.string().min(10), userAgent: z.string().optional() }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("push_subscriptions")
      .upsert(
        {
          user_id: userId,
          token: data.token,
          user_agent: data.userAgent ?? null,
          last_seen_at: new Date().toISOString(),
        },
        { onConflict: "token" },
      );
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const removeMyPushToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ token: z.string() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error } = await supabase
      .from("push_subscriptions")
      .delete()
      .eq("user_id", userId)
      .eq("token", data.token);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const hasMyPushToken = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ token: z.string() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: row } = await context.supabase
      .from("push_subscriptions")
      .select("id")
      .eq("user_id", userId)
      .eq("token", data.token)
      .maybeSingle();
    return { subscribed: !!row };
  });

export const notifyValidation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        title: z.string().min(1).max(200),
        body: z.string().max(500).optional(),
        link: z.string().optional(),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Admins qui reçoivent les demandes de validation
    const { data: admins } = await supabaseAdmin
      .from("user_roles")
      .select("user_id")
      .eq("role", "admin");
    const adminIds = (admins ?? []).map((a) => a.user_id);
    if (adminIds.length === 0) return { sent: 0 };

    // Filtrer selon la préférence notify_validation (défaut: activé)
    const { data: prefs } = await supabaseAdmin
      .from("notification_preferences")
      .select("user_id, notify_validation")
      .in("user_id", adminIds);
    const disabled = new Set(
      (prefs ?? []).filter((p) => p.notify_validation === false).map((p) => p.user_id),
    );
    const optedIn = adminIds.filter((id) => !disabled.has(id));
    if (optedIn.length === 0) return { sent: 0 };

    // Notification in-app pour chaque admin opt-in
    const rows = optedIn.map((uid) => ({
      user_id: uid,
      title: data.title,
      body: data.body ?? null,
      link: data.link ?? null,
      kind: "validation",
    }));
    await supabaseAdmin.from("notifications").insert(rows);

    // Push FCM
    const { data: subs } = await supabaseAdmin
      .from("push_subscriptions")
      .select("token")
      .in("user_id", optedIn);
    const tokens = (subs ?? []).map((s) => s.token);
    if (tokens.length === 0) return { sent: 0 };

    const { sendPushToTokens } = await import("@/lib/fcm.server");
    const result = await sendPushToTokens(tokens, {
      title: data.title,
      body: data.body ?? "",
      link: data.link ?? "/dashboard",
    });
    if (result.invalidTokens.length > 0) {
      await supabaseAdmin
        .from("push_subscriptions")
        .delete()
        .in("token", result.invalidTokens);
    }
    // Ne pas exclure l'auteur : la demande peut venir d'un admin qui souhaite aussi le suivi.
    void context;
    return { sent: result.sent };
  });