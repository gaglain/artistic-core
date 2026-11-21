import { test } from 'node:test';
import assert from 'node:assert/strict';
import { deletionMessageId, uniqueMessageUid } from './mail-delete-rules';
test('synced deletion requires the original message identity, never its subject', () => {
  assert.equal(deletionMessageId(' <one@example.fr> '), '<one@example.fr>');
  assert.throws(() => deletionMessageId(null));
});
test('ambiguous matches cannot delete multiple emails', () => {
  assert.throws(() => uniqueMessageUid([12, 13]));
  assert.equal(uniqueMessageUid([12]), 12);
  assert.equal(uniqueMessageUid([]), null);
});
test('mailbox commands cannot be injected through message identity', () => {
  assert.throws(() => deletionMessageId('<one>\r\nEXPUNGE'));
});
