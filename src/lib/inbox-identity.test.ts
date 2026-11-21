import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMessageId, mailReceivedAt, recentMailSince } from './inbox-identity';
test('replies with the same subject retain their distinct message identities', () => {
  assert.notEqual(normalizeMessageId(' <reply-1@example.fr> '), normalizeMessageId('<reply-2@example.fr>'));
});
test('missing identities stay null for legacy matching', () => {
  assert.equal(normalizeMessageId(' '), null);
});
test('recent mail includes a sixty-day recovery window even when read elsewhere', () => {
  assert.equal(recentMailSince(new Date('2026-11-21T12:00:00Z')).toISOString(), '2026-09-22T12:00:00.000Z');
});
test('invalid sender date falls back safely', () => {
  assert.equal(mailReceivedAt('invalid', new Date('2026-11-21T12:00:00Z')), '2026-11-21T12:00:00.000Z');
});
