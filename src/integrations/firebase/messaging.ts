import { initializeApp, getApps, getApp } from "firebase/app";
import { getMessaging, getToken, onMessage, isSupported } from "firebase/messaging";
import { loadFirebaseConfig, VAPID_PUBLIC_KEY } from "./config";

export async function ensurePushSupported(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  if (!("serviceWorker" in navigator) || !("Notification" in window)) return false;
  try {
    return await isSupported();
  } catch {
    return false;
  }
}

async function getFirebaseApp() {
  const config = await loadFirebaseConfig();
  return getApps().length ? getApp() : initializeApp(config);
}

export async function registerPushToken(): Promise<string> {
  const supported = await ensurePushSupported();
  if (!supported) throw new Error("Ce navigateur ne supporte pas les notifications push.");

  const permission = await Notification.requestPermission();
  if (permission !== "granted") throw new Error("Permission refusée.");

  const registration = await navigator.serviceWorker.register("/firebase-messaging-sw.js", {
    scope: "/",
  });
  await navigator.serviceWorker.ready;

  const app = await getFirebaseApp();
  const messaging = getMessaging(app);

  const token = await getToken(messaging, {
    vapidKey: VAPID_PUBLIC_KEY,
    serviceWorkerRegistration: registration,
  });
  if (!token) throw new Error("Impossible d'obtenir un token FCM.");

  // Foreground messages → show a browser notification too
  onMessage(messaging, (payload) => {
    const title = payload.notification?.title || payload.data?.title || "Notification";
    const body = payload.notification?.body || payload.data?.body || "";
    if (Notification.permission === "granted") {
      new Notification(title, { body, icon: "/icon-192.png" });
    }
  });

  return token;
}