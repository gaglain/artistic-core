export type ReminderSettings = {
  reminders_enabled: boolean;
  reminder_first_delay_days: number;
  reminder_interval_days: number;
  reminder_max_count: number;
};

export type ReminderHistory = {
  due_date: string | null;
  reminder_count: number;
  last_reminder_at: string | null;
};

const DAY = 86_400_000;

export function settingsForInvoice(
  creator: string | null,
  settings: (ReminderSettings & { user_id: string })[],
): ReminderSettings | null {
  if (creator) return settings.find((row) => row.user_id === creator) ?? null;
  // Legacy imports have no creator; only an unambiguous configuration is safe.
  return settings.length === 1 ? settings[0] ?? null : null;
}

export function reminderIsDue(invoice: ReminderHistory, settings: ReminderSettings, now: Date) {
  if (!settings.reminders_enabled || !invoice.due_date || invoice.reminder_count >= settings.reminder_max_count) return false;
  const due = Date.parse(`${invoice.due_date}T00:00:00Z`);
  if (!Number.isFinite(due) || now.getTime() - due < settings.reminder_first_delay_days * DAY) return false;
  if (invoice.last_reminder_at) {
    const last = Date.parse(invoice.last_reminder_at);
    if (!Number.isFinite(last) || now.getTime() - last < Math.max(1, settings.reminder_interval_days) * DAY) return false;
  } else if (invoice.reminder_count > 0) {
    // Missing history must never cause daily catch-up sends.
    return false;
  }
  return true;
}

export async function sendAndRecordReminder(
  invoice: ReminderHistory,
  settings: ReminderSettings,
  send: () => Promise<unknown>,
  record: (history: { reminder_count: number; last_reminder_at: string }) => Promise<void>,
  now = new Date(),
) {
  if (!reminderIsDue(invoice, settings, now)) return false;
  await send();
  await record({ reminder_count: invoice.reminder_count + 1, last_reminder_at: now.toISOString() });
  return true;
}