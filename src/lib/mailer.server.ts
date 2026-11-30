export interface SendMailInput {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string;
  fromName?: string;
  attachments?: MailAttachment[];
  inReplyTo?: string;
  references?: string[];
  clientId?: string | null;
  projectId?: string | null;
}

export interface MailAttachment {
  filename: string;
  contentBase64: string;
  contentType?: string;
}


// Cloudflare Workers exposes `navigator.userAgent === "Cloudflare-Workers"`.
function isWorkersRuntime(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof (navigator as any).userAgent === "string" &&
    (navigator as any).userAgent.includes("Cloudflare-Workers")
  );
}

export async function sendMail(input: SendMailInput) {
  const host = process.env['INFOMANIAK_SMTP_HOST'];
  const port = Number(process.env['INFOMANIAK_SMTP_PORT'] ?? 465);
  const user = process.env['INFOMANIAK_SMTP_USER'];
  const pass = process.env['INFOMANIAK_SMTP_PASSWORD'];

  if (!host || !user || !pass) {
    throw new Error("SMTP Infomaniak non configuré (INFOMANIAK_SMTP_*).");
  }

  const from = { name: input.fromName ?? "Studio Gaglain", email: user };
  const text = input.text ?? (input.html ? stripHtml(input.html) : undefined);

  const messageId = `<${crypto.randomUUID()}@${user.split('@').at(-1)}>`;
  const headers: Record<string, string> = {'Message-ID': messageId, Date: new Date().toUTCString()};
  if (input.inReplyTo && !/[\r\n]/.test(input.inReplyTo)) headers['In-Reply-To'] = input.inReplyTo;
  if (input.references?.length) headers['References'] = input.references.filter(id => !/[\r\n]/.test(id)).join(' ');
  let raw: Uint8Array;
  if (isWorkersRuntime()) {
    // Production: Cloudflare Workers → worker-mailer (cloudflare:sockets).
    const { WorkerMailer, Email } = await import("worker-mailer");
    const mailer = await WorkerMailer.connect({
    credentials: { username: user, password: pass },
    authType: "plain",
    host,
    port,
    secure: port === 465,
  });
    try {
      const emailOptions = {
        from,
        headers,
        to: Array.isArray(input.to) ? input.to.map((email) => ({ email })) : { email: input.to },
        reply: input.replyTo ? { email: input.replyTo } : undefined,
        subject: input.subject,
        html: input.html,
        text,
        attachments: input.attachments?.map((a) => ({
          filename: a.filename,
          content: a.contentBase64,
          mimeType: a.contentType,
        })),
      };
      const { unstuffSmtpMime } = await import('./mail-threads');
      raw = new TextEncoder().encode(unstuffSmtpMime(new Email(emailOptions).getEmailData()));
      await mailer.send(emailOptions);
    } finally {
      await mailer.close().catch(() => {});
    }
    const {recordSentMail} = await import('./mail-sent.server');
    return recordSentMail({...input, text}, user, messageId, raw);
  }

  // Dev (Node.js): nodemailer.
  const nodemailer = await import("nodemailer");
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
  const emailOptions = {
    headers,
    messageId,
    from: `"${from.name}" <${from.email}>`,
    to: Array.isArray(input.to) ? input.to.join(", ") : input.to,
    replyTo: input.replyTo,
    subject: input.subject,
    html: input.html,
    text,
    attachments: input.attachments?.map((a) => ({
      filename: a.filename,
      content: Buffer.from(a.contentBase64, "base64"),
      contentType: a.contentType,
    })),
  };
  const composer = nodemailer.createTransport({streamTransport:true,buffer:true,newline:'windows'});
  const compiled = await composer.sendMail(emailOptions);
  raw = new Uint8Array(compiled.message as Buffer);
  await transporter.sendMail({envelope:{from:user,to:Array.isArray(input.to)?input.to:[input.to]}, raw:Buffer.from(raw)});
  const {recordSentMail} = await import('./mail-sent.server');
  return recordSentMail({...input, text}, user, messageId, raw);
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}