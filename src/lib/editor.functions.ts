import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB

export const uploadEditorImage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: { dataUrl: string; filename?: string }) => {
    if (!data?.dataUrl || typeof data.dataUrl !== "string") {
      throw new Error("dataUrl is required");
    }
    if (!data.dataUrl.startsWith("data:image/")) {
      throw new Error("Only image data URLs are accepted");
    }
    return { dataUrl: data.dataUrl, filename: data.filename ?? "image" };
  })
  .handler(async ({ data, context }) => {
    const { userId } = context;
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(data.dataUrl);
    if (!match) throw new Error("Invalid data URL");
    const contentType = match[1];
    const b64 = match[2];
    const buf = Buffer.from(b64, "base64");
    if (buf.byteLength > MAX_BYTES) throw new Error("Image trop volumineuse (max 8 Mo)");
    const ext = contentType.split("/")[1]?.split(";")[0] || "png";
    const key = `editor/${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.storage
      .from("site-assets")
      .upload(key, buf, { contentType, upsert: false });
    if (error) throw new Error(error.message);
    return { url: `/api/public/site-image/${key}`, path: key };
  });