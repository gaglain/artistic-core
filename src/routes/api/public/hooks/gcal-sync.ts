import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/hooks/gcal-sync")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization")?.replace("Bearer ", "");
        const apikey = request.headers.get("apikey") ?? auth;
        if (!apikey || apikey !== process.env.SUPABASE_PUBLISHABLE_KEY) {
          return new Response("Unauthorized", { status: 401 });
        }
        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { pullGoogleEvents } = await import("@/lib/gcal.server");
          const result = await pullGoogleEvents(supabaseAdmin);
          return Response.json({ ok: true, ...result });
        } catch (e) {
          const msg = e instanceof Error ? e.message : String(e);
          console.error("gcal-sync failed:", msg);
          return new Response(JSON.stringify({ ok: false, error: msg }), { status: 500, headers: { "content-type": "application/json" } });
        }
      },
    },
  },
});