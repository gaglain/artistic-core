import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reminderIsDue, sendAndRecordReminder, settingsForInvoice, type ReminderHistory } from './invoice-reminder-rules';

const settings = { reminders_enabled: true, reminder_first_delay_days: 7, reminder_interval_days: 15, reminder_max_count: 3 };
const invoice: ReminderHistory = { due_date: '2026-11-13', reminder_count: 0, last_reminder_at: null };

test('each invoice uses its author settings, not an arbitrary first configuration', () => {
  const rows = [{ ...settings, user_id: 'other', reminder_interval_days: 1 }, { ...settings, user_id: 'owner' }];
  const selected = settingsForInvoice('owner', rows);
  assert.equal(selected?.reminder_interval_days, 15);
  assert.equal(settingsForInvoice('missing', rows), null);
  assert.equal(settingsForInvoice(null, rows), null);
  assert.equal(settingsForInvoice(null, [rows[1] ?? rows[0] ?? { ...settings, user_id: 'owner' }])?.reminder_interval_days, 15);
});

test('first reminder waits seven full days after the due date', () => {
  assert.equal(reminderIsDue(invoice, settings, new Date('2026-11-19T23:59:59Z')), false);
  assert.equal(reminderIsDue(invoice, settings, new Date('2026-11-20T00:00:00Z')), true);
});
test('subsequent reminders wait fifteen full days, never yesterday then today', () => {
  const reminded = { ...invoice, reminder_count: 1, last_reminder_at: '2026-11-21T09:00:00Z' };
  assert.equal(reminderIsDue(reminded, settings, new Date('2026-11-22T09:00:00Z')), false);
  assert.equal(reminderIsDue(reminded, settings, new Date('2026-12-06T08:59:59Z')), false);
  assert.equal(reminderIsDue(reminded, settings, new Date('2026-12-06T09:00:00Z')), true);
});
test('no fourth reminder after the configured maximum of three', () => {
  assert.equal(reminderIsDue({ ...invoice, reminder_count: 3, last_reminder_at: '2026-11-01T09:00:00Z' }, settings, new Date('2026-12-06T09:00:00Z')), false);
});
test('successful send persists both history fields and prevents a next-day send', async () => {
  let stored = { ...invoice };
  let sends = 0;
  const send = async () => { sends++; };
  const record = async (history: { reminder_count: number; last_reminder_at: string }) => { stored = { ...stored, ...history }; };
  assert.equal(await sendAndRecordReminder(stored, settings, send, record, new Date('2026-11-21T09:00:00Z')), true);
  assert.equal(stored.reminder_count, 1);
  assert.equal(stored.last_reminder_at, '2026-11-21T09:00:00.000Z');
  assert.equal(await sendAndRecordReminder(stored, settings, send, record, new Date('2026-11-22T09:00:00Z')), false);
  assert.equal(sends, 1);
});
test('failed email sends do not increment the sent history', async () => {
  let recorded = false;
  await assert.rejects(sendAndRecordReminder(invoice, settings, async () => { throw new Error('SMTP failed'); }, async () => { recorded = true; }, new Date('2026-11-21T09:00:00Z')));
  assert.equal(recorded, false);
});