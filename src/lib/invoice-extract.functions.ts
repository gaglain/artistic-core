import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const extractInvoicePdf = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        filename: z.string().min(1).max(200),
        base64: z.string().min(10).max(15_000_000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    const { data: rows } = await context.supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId)
      .in("role", ["admin", "collaborator", "accountant"])
      .limit(1);
    if (!rows || rows.length === 0) throw new Error("Réservé à l'équipe.");
    const { extractInvoiceFromPdf } = await import("./invoice-extract.server");
    return extractInvoiceFromPdf(data.base64, data.filename);
  });
