// FCM HTTP v1 sender using service account credentials.
// Uses Web Crypto (RS256 JWT) — works on Cloudflare Workers.

type ServiceAccount = {
  client_email: string;
  private_key: string;
  project_id: string;
};

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const b64 = pem
    .replace(/-----BEGIN PRIVATE KEY-----/g, "")
    .replace(/-----END PRIVATE KEY-----/g, "")
    .replace(/\s/g, "");
  const bin = atob(b64);
  const buf = new ArrayBuffer(bin.length);
  const view = new Uint8Array(buf);
  for (let i = 0; i < bin.length; i++) view[i] = bin.charCodeAt(i);
  return buf;
}

function b64url(input: string | Uint8Array): string {
  const bytes =
    typeof input === "string" ? new TextEncoder().encode(input) : input;
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}

let cachedToken: { token: string; exp: number } | null = null;

async function getAccessToken(sa: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.exp - 60 > now) return cachedToken.token;

  const header = { alg: "RS256", typ: "JWT" };
  const payload = {
    iss: sa.client_email,
    scope: "https://www.googleapis.com/auth/firebase.messaging",
    aud: "https://oauth2.googleapis.com/token",
    iat: now,
    exp: now + 3600,
  };
  const unsigned = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;

  const key = await crypto.subtle.importKey(
    "pkcs8",
    pemToArrayBuffer(sa.private_key),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(unsigned),
  );
  const jwt = `${unsigned}.${b64url(new Uint8Array(sig))}`;

  const resp = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  if (!resp.ok) {
    const t = await resp.text();
    throw new Error(`OAuth token error: ${resp.status} ${t}`);
  }
  const json = (await resp.json()) as { access_token: string; expires_in: number };
  cachedToken = { token: json.access_token, exp: now + json.expires_in };
  return json.access_token;
}

function loadServiceAccount(): ServiceAccount {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON manquant");
  const sa = JSON.parse(raw) as ServiceAccount;
  if (!sa.client_email || !sa.private_key || !sa.project_id) {
    throw new Error("FIREBASE_SERVICE_ACCOUNT_JSON invalide");
  }
  return sa;
}

export type PushPayload = {
  title: string;
  body: string;
  link?: string;
  badge?: number;
};

export async function sendPushToTokens(
  tokens: string[],
  payload: PushPayload,
): Promise<{ sent: number; invalidTokens: string[] }> {
  if (tokens.length === 0) return { sent: 0, invalidTokens: [] };
  const sa = loadServiceAccount();
  const accessToken = await getAccessToken(sa);
  const endpoint = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;

  const invalidTokens: string[] = [];
  let sent = 0;

  await Promise.all(
    tokens.map(async (token) => {
      const message = {
        message: {
          token,
          data: {
            title: payload.title,
            body: payload.body,
            ...(payload.link ? { link: payload.link } : {}),
            ...(payload.badge != null ? { badge: String(payload.badge) } : {}),
          },
          webpush: {
            headers: { Urgency: "high", TTL: "86400" },
            fcm_options: { link: payload.link || "/crm" },
          },
        },
      };
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          authorization: `Bearer ${accessToken}`,
          "content-type": "application/json",
        },
        body: JSON.stringify(message),
      });
      if (res.ok) {
        sent++;
      } else if (res.status === 404 || res.status === 400) {
        invalidTokens.push(token);
      } else {
        // Log server-side, don't fail the whole batch
        const t = await res.text();
        console.error("FCM send error", res.status, t);
      }
    }),
  );

  return { sent, invalidTokens };
}

/**
 * Envoie un push à des utilisateurs en calculant, pour chacun, le nombre de
 * notifications non lues → la pastille rouge (badge) de l'icône PWA reste
 * juste même quand l'app est fermée.
 */
export async function sendPushToUsers(
  userIds: string[],
  payload: Omit<PushPayload, "badge">,
): Promise<{ sent: number }> {
  if (userIds.length === 0) return { sent: 0 };
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

  const { data: subs } = await supabaseAdmin
    .from("push_subscriptions")
    .select("user_id, token")
    .in("user_id", userIds);
  if (!subs || subs.length === 0) return { sent: 0 };

  let sent = 0;
  const invalid: string[] = [];

  await Promise.all(
    userIds.map(async (uid) => {
      const tokens = subs.filter((s) => s.user_id === uid).map((s) => s.token);
      if (tokens.length === 0) return;
      const { count } = await supabaseAdmin
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("user_id", uid)
        .eq("is_read", false);
      const res = await sendPushToTokens(tokens, {
        ...payload,
        badge: count ?? 1,
      });
      sent += res.sent;
      invalid.push(...res.invalidTokens);
    }),
  );

  if (invalid.length > 0) {
    await supabaseAdmin.from("push_subscriptions").delete().in("token", invalid);
  }
  return { sent };
}