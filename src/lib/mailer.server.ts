export interface SendMailInput {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string;
  fromName?: string;
  attachments?: MailAttachment[];
}

export interface MailAttachment {
  filename: string;
  contentBase64: string;
  contentType?: string;
}

function base64ToUint8Array(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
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
  const host = process.env.INFOMANIAK_SMTP_HOST!;
  const port = Number(process.env.INFOMANIAK_SMTP_PORT ?? 465);
  const user = process.env.INFOMANIAK_SMTP_USER!;
  const pass = process.env.INFOMANIAK_SMTP_PASSWORD!;

  if (!host || !user || !pass) {
    throw new Error("SMTP Infomaniak non configuré (INFOMANIAK_SMTP_*).");
  }

  const from = { name: input.fromName ?? "Studio Gaglain", email: user };
  const text = input.text ?? (input.html ? stripHtml(input.html) : undefined);

  if (isWorkersRuntime()) {
    // Production: Cloudflare Workers → worker-mailer (cloudflare:sockets).
    const { WorkerMailer } = await import("worker-mailer");
    const mailer = await WorkerMailer.connect({
    credentials: { username: user, password: pass },
    authType: "plain",
    host,
    port,
    secure: port === 465,
  });
    try {
      await mailer.send({
        from,
        to: Array.isArray(input.to) ? input.to.map((email) => ({ email })) : { email: input.to },
        reply: input.replyTo ? { email: input.replyTo } : undefined,
        subject: input.subject,
        html: input.html,
        text,
        attachments: input.attachments?.map((a) => ({
          filename: a.filename,
          content: base64ToUint8Array(a.contentBase64),
          contentType: a.contentType,
        })),
      });
    } finally {
      await mailer.close().catch(() => {});
    }
    return;
  }

  // Dev (Node.js): nodemailer.
  const nodemailer = await import("nodemailer");
  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  });
  await transporter.sendMail({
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
  });
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}