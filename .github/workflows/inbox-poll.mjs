import { ImapFlow } from "imapflow";
import { simpleParser } from "mailparser";

const {
  IMAP_HOST,
  IMAP_PORT = "993",
  IMAP_USER,
  IMAP_PASS,
  INGEST_URL,
  INGEST_SECRET,
} = process.env;

if (!IMAP_HOST || !IMAP_USER || !IMAP_PASS || !INGEST_URL || !INGEST_SECRET) {
  console.error("Missing env vars");
  process.exit(1);
}

const client = new ImapFlow({
  host: IMAP_HOST,
  port: Number(IMAP_PORT),
  secure: Number(IMAP_PORT) === 993,
  auth: { user: IMAP_USER, pass: IMAP_PASS },
  logger: false,
});

const emails = [];
const uids = [];

await client.connect();
const lock = await client.getMailboxLock("INBOX");
try {
  for await (const msg of client.fetch({ seen: false }, { uid: true, source: true })) {
    try {
      const p = await simpleParser(msg.source);
      const from = p.from?.value?.[0];
      if (!from?.address) { uids.push(msg.uid); continue; }
      const toVal = Array.isArray(p.to) ? p.to[0]?.value?.[0] : p.to?.value?.[0];
      emails.push({
        message_id: p.messageId ?? null,
        from_email: from.address,
        from_name: from.name || null,
        to_email: toVal?.address ?? null,
        subject: p.subject ?? null,
        body_text: p.text ?? null,
        body_html: p.html || null,
        received_at: (p.date ?? new Date()).toISOString(),
      });
      uids.push(msg.uid);
    } catch (e) {
      console.error("parse failed", msg.uid, e?.message);
    }
  }
} finally {
  lock.release();
}

let ingestOk = true;
if (emails.length > 0) {
  const res = await fetch(INGEST_URL, {
    method: "POST",
    headers: { "content-type": "application/json", "x-ingest-secret": INGEST_SECRET },
    body: JSON.stringify({ emails }),
  });
  const body = await res.text();
  console.log(`ingest status=${res.status} body=${body}`);
  ingestOk = res.ok && res.status !== 207;
}

if (ingestOk && uids.length > 0) {
  await client.messageFlagsAdd(uids, ["\\Seen"], { uid: true });
}
await client.logout().catch(() => {});
console.log(`done: fetched=${emails.length} marked=${uids.length}`);