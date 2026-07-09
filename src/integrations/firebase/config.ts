// Public Firebase Web config — apiKey is fetched at runtime from /api/public/firebase-config.json
// (backed by the server-side GOOGLE_API_KEY secret). Firebase Web apiKeys are public identifiers.
export type FirebaseWebConfig = {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  measurementId?: string;
};

export const FIREBASE_CONFIG_URL = "/api/public/firebase-config.json";

let cached: FirebaseWebConfig | null = null;
export async function loadFirebaseConfig(): Promise<FirebaseWebConfig> {
  if (cached) return cached;
  const res = await fetch(FIREBASE_CONFIG_URL, { cache: "no-store" });
  if (!res.ok) throw new Error("Firebase config indisponible");
  cached = (await res.json()) as FirebaseWebConfig;
  return cached;
}

// Web Push VAPID public key (from Firebase Console → Cloud Messaging → Web Push certificates).
export const VAPID_PUBLIC_KEY =
  "BOBRtRQ_6TLHW5M00Ds8p7kv-06qMcthEcDypnoIkWy7tQioEBb4mo7aznRwULNI4Wk_P3uV8vePV1MUH0iXGyE";