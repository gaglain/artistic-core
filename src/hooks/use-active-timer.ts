import { useEffect, useState } from "react";

export const TIME_TRACKER_STORAGE_KEY = "time-tracker-state-v1";
export const TIME_TRACKER_EVENT = "time-tracker-change";

export type ActiveTimer = {
  taskId: string | null;
  projectId: string | null;
  clientId: string | null;
  label: string;
  startedAt: number;
  accumulatedMs: number;
  paused: boolean;
};

function read(): ActiveTimer | null {
  try {
    const raw = localStorage.getItem(TIME_TRACKER_STORAGE_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as ActiveTimer;
    return typeof s?.startedAt === "number" ? s : null;
  } catch {
    return null;
  }
}

/** Live-ticking view of the running time tracker (null when idle). */
export function useActiveTimer() {
  const [timer, setTimer] = useState<ActiveTimer | null>(null);
  const [, setTick] = useState(0);

  useEffect(() => {
    setTimer(read());
    const sync = () => setTimer(read());
    window.addEventListener(TIME_TRACKER_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(TIME_TRACKER_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  useEffect(() => {
    if (!timer || timer.paused) return;
    const i = setInterval(() => setTick((t) => t + 1), 1000);
    return () => clearInterval(i);
  }, [timer]);

  if (!timer) return { timer: null as ActiveTimer | null, elapsedMs: 0, elapsedMinutes: 0 };
  const elapsedMs = timer.accumulatedMs + (timer.paused ? 0 : Date.now() - timer.startedAt);
  return { timer, elapsedMs, elapsedMinutes: Math.floor(elapsedMs / 60000) };
}

export function formatDuration(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
