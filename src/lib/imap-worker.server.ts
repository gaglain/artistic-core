// Minimal IMAP client over cloudflare:sockets (production Worker runtime).
import { recentMailSince } from "./inbox-identity";
export interface RawMail { uid: number; source: Uint8Array }

export async function connectImapWorker(opts: {
  host: string; port: number; user: string; pass: string; max?: number; folder?: string;
}) {
  // @ts-ignore - runtime module available on Workers only
  const { connect } = await import(/* @vite-ignore */ "cloudflare:sockets");
  const socket = connect({ hostname: opts.host, port: opts.port }, { secureTransport: opts.port === 993 ? "on" : "off" });
  const writer = socket.writable.getWriter();
  const reader = socket.readable.getReader();
  const enc = new TextEncoder();
  const dec = new TextDecoder();
  let buf = new Uint8Array(0);
  let tagN = 0;

  async function fill() {
    const { value, done } = await reader.read();
    if (done) throw new Error("Connexion IMAP fermée");
    const n = new Uint8Array(buf.length + value.length);
    n.set(buf); n.set(value, buf.length); buf = n;
  }
  async function readLine(): Promise<string> {
    for (;;) {
      for (let i = 0; i + 1 < buf.length; i++) {
        if (buf[i] === 13 && buf[i + 1] === 10) {
          const line = dec.decode(buf.subarray(0, i));
          buf = buf.subarray(i + 2);
          return line;
        }
      }
      await fill();
    }
  }
  async function readBytes(n: number) {
    while (buf.length < n) await fill();
    const out = buf.slice(0, n);
    buf = buf.subarray(n);
    return out;
  }
  // Returns untagged lines plus literals attached.
  async function cmd(command: string) {
    const tag = `A${++tagN}`;
    await writer.write(enc.encode(`${tag} ${command}\r\n`));
    const items: { line: string; literal?: Uint8Array }[] = [];
    for (;;) {
      const line = await readLine();
      if (line.startsWith(tag + " ")) {
        if (!line.startsWith(`${tag} OK`)) throw new Error(`IMAP: ${line.slice(tag.length + 1)}`);
        return items;
      }
      const m = line.match(/\{(\d+)\}$/);
      if (m) {
        const literal = await readBytes(Number(m[1]));
        items.push({ line, literal });
      } else items.push({ line });
    }
  }
  const q = (s: string) => `"${s.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

  try {
    await readLine(); // greeting
    await cmd(`LOGIN ${q(opts.user)} ${q(opts.pass)}`);
    await cmd(`SELECT ${q(opts.folder ?? "INBOX")}`);
    return {
      cmd,
      quote: q,
      append: async (folder: string, source: Uint8Array) => {
        const tag = `A${++tagN}`;
        await writer.write(enc.encode(`${tag} APPEND ${q(folder)} (\\Seen) {${source.byteLength}}\r\n`));
        for (;;) {
          const line = await readLine();
          if (line.startsWith('+')) break;
          if (line.startsWith(tag + ' ')) throw new Error(`IMAP APPEND refusé: ${line.slice(tag.length + 1)}`);
        }
        await writer.write(source);
        await writer.write(enc.encode('\r\n'));
        for (;;) {
          const line = await readLine();
          if (line.startsWith(tag + ' ')) {
            if (!line.startsWith(`${tag} OK`)) throw new Error(`IMAP APPEND: ${line.slice(tag.length + 1)}`);
            return;
          }
        }
      },
      close: async () => {
        try { await cmd("LOGOUT"); } catch { /* ignore */ }
        try { await socket.close(); } catch { /* ignore */ }
      },
    };
  } catch (e) {
    try { await socket.close(); } catch { /* ignore */ }
    throw e;
  }
}

export async function fetchUnseenWorker(opts: {
  host: string; port: number; user: string; pass: string; max?: number; folder?: string;
}) {
  const session = await connectImapWorker(opts);
  try {
    const since = recentMailSince();
    const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const search = await session.cmd(`UID SEARCH SINCE ${since.getUTCDate()}-${months[since.getUTCMonth()]}-${since.getUTCFullYear()}`);
    const uids = search.flatMap((i) => i.line.startsWith("* SEARCH") ? i.line.slice(8).trim().split(/\s+/) : [])
      .filter(Boolean).map(Number).slice(-(opts.max ?? 100)).reverse();
    const mails: RawMail[] = [];
    for (const uid of uids) {
      const res = await session.cmd(`UID FETCH ${uid} BODY.PEEK[]`);
      const literal = res.find((r) => r.literal)?.literal;
      if (literal) mails.push({ uid, source: literal });
    }
    return { mails, close: session.close };
  } catch (error) {
    await session.close();
    throw error;
  }
}
