import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { groupMailThreads, unstuffSmtpMime, type ThreadMail } from './mail-threads';
const mail = (id: string, overrides: Partial<ThreadMail> = {}): ThreadMail => ({
 id, subject: 'Test Logo Tony Créations & Services', from_email: 'tony@example.test', to_email: 'studio@example.test', direction: 'inbound',
 message_id: `<${id}@test>`, in_reply_to: null, reference_ids: [], received_at: `2026-11-${id === '1' ? '28' : '29'}T10:00:00Z`, is_read: false, is_archived: false, project_id: null, ...overrides,
});
describe('mail conversations', () => {
 it('keeps same subject replies and sent messages together chronologically', () => {
  const groups = groupMailThreads([mail('2', {subject:'Re: Test Logo Tony Créations & Services'}), mail('1'), mail('3', {direction:'outbound', from_email:'studio@example.test', to_email:'tony@example.test', subject:'Re: Re: Test Logo Tony Créations & Services', received_at:'2026-11-30T10:00:00Z'})]);
  assert.equal(groups.length,1); assert.deepEqual(groups[0]?.map(m=>m.id),['1','2','3']);
 });
 it('does not combine different correspondents using the same subject', () => assert.equal(groupMailThreads([mail('1'),mail('2',{from_email:'other@example.test'})]).length,2));
 it('links changed subject replies via Message-ID references', () => assert.equal(groupMailThreads([mail('1'),mail('2',{subject:'Nouvelle version',in_reply_to:'<1@test>'})]).length,1));
 it('groups the same client using several email addresses',()=>assert.equal(groupMailThreads([mail('1',{client_id:'tony'}),mail('2',{client_id:'tony',from_email:'tony.pro@example.test'})]).length,1));
 it('joins unlinked IMAP sent copies using an address already linked in the history',()=>assert.equal(groupMailThreads([mail('1',{client_id:'tony'}),mail('2',{direction:'outbound',from_email:'studio@example.test',to_email:'tony@example.test'})]).length,1));
 it('retains separate subjectless messages', () => assert.equal(groupMailThreads([mail('1',{subject:null}),mail('2',{subject:null})]).length,2));
 it('retains received and sent attachment metadata without deduplication by subject', () => {
  const groups=groupMailThreads([{...mail('1'), attachments:['received.pdf']},{...mail('2',{direction:'outbound',from_email:'studio@example.test',to_email:'tony@example.test'}), attachments:['sent.jpg']}]);
  assert.deepEqual(groups[0]?.map(m=>m.attachments),[['received.pdf'],['sent.jpg']]);
 });
 it('removes SMTP framing and dot stuffing for the IMAP copy',()=>assert.equal(unstuffSmtpMime('Header: test\r\n\r\n..text\r\n.\r\n'),'Header: test\r\n\r\n.text'));
});
