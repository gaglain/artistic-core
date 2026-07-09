import { WorkerMailer } from "worker-mailer";

export interface SendMailInput {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  replyTo?: string;
  fromName?: string;
}

export async function sendMail(input: SendMailInput) {
  const host = process.env.INFOMANIAK_SMTP_HOST!;
  const port = Number(process.env.INFOMANIAK_SMTP_PORT ?? 465);
  const user = process.env.INFOMANIAK_SMTP_USER!;
  const pass = process.env.INFOMANIAK_SMTP_PASSWORD!;

  if (!host || !user || !pass) {
    throw new Error("SMTP Infomaniak non configuré (INFOMANIAK_SMTP_*).");
  }

  const mailer = await WorkerMailer.connect({
    credentials: { username: user, password: pass },
    authType: "plain",
    host,
    port,
    secure: port === 465,
  });

  try {
    await mailer.send({
      from: { name: input.fromName ?? "Studio Gaglain", email: user },
      to: Array.isArray(input.to) ? input.to.map((email) => ({ email })) : { email: input.to },
      replyTo: input.replyTo ? { email: input.replyTo } : undefined,
      subject: input.subject,
      html: input.html,
      text: input.text ?? (input.html ? stripHtml(input.html) : undefined),
    });
  } finally {
    await mailer.close().catch(() => {});
  }
}

function stripHtml(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}