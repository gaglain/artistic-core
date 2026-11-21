export function normalizeMessageId(value: string | null | undefined): string | null {
  return value?.trim() || null;
}
export function mailReceivedAt(value: string | Date | null | undefined, fallback = new Date()): string {
  const date = value ? new Date(value) : fallback;
  return Number.isNaN(date.getTime()) ? fallback.toISOString() : date.toISOString();
}
export function recentMailSince(now = new Date()): Date {
  return new Date(now.getTime() - 60 * 86400000);
}
