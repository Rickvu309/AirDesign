import { signInRoutes } from "@airdesign/catalog"
import { createTransport } from "nodemailer"

export type Mail = {
  readonly to: string
  readonly subject: string
  readonly text: string
  readonly html: string
}

export type Sender = (mail: Mail) => Promise<void>

export function escaped(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

export function signLink(publicOrigin: string, token: string): string {
  return `${publicOrigin}${signInRoutes.link.path}?token=${encodeURIComponent(token)}`
}

export type ResendAccount = {
  readonly key: string
  readonly from: string
}

export async function sendWithResend(mail: Mail, { key, from }: ResendAccount): Promise<void> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${key}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [mail.to],
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    }),
  })
  if (!response.ok) {
    throw new Error("resend refused the message")
  }
}

export type SmtpAccount = {
  readonly url: string
  readonly from: string
}

export function smtpSender({ url, from }: SmtpAccount): Sender {
  const transport = createTransport(url)
  return async (mail) => {
    await transport.sendMail({ from, to: mail.to, subject: mail.subject, text: mail.text, html: mail.html })
  }
}

export function logSender(write: (line: string) => void): Sender {
  return async (mail) => {
    write(`No mail service is set (SMTP_URL), so this mail to ${mail.to} is shown here instead.\n${mail.text}`)
  }
}
