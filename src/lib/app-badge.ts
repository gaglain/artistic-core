// App Badging API — force le point/pastille rouge sur l'icône (iOS 16.4+ PWA, Android, desktop).
export function isBadgeSupported(): boolean {
  return typeof navigator !== "undefined" && "setAppBadge" in navigator;
}

export async function setAppBadge(count: number) {
  if (typeof navigator === "undefined") return;
  try {
    if (count > 0) {
      await (navigator as any).setAppBadge?.(count);
    } else {
      await (navigator as any).clearAppBadge?.();
    }
  } catch {
    /* non supporté ou hors PWA installée */
  }
  // Informe le service worker pour qu'il garde le compteur à jour en arrière-plan.
  try {
    const reg = await navigator.serviceWorker?.ready;
    reg?.active?.postMessage({ type: "SET_BADGE", count });
  } catch {
    /* SW non prêt */
  }
}

export async function clearAppBadge() {
  await setAppBadge(0);
}
