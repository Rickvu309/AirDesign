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

const shownAs: Readonly<Record<string, string>> = { "\\": "\\\\", "\n": "\\n", "\r": "\\r", "\t": "\\t" }

function unsafeInLog(point: number): boolean {
  return (
    point < 0x20 ||
    (point >= 0x7f && point <= 0x9f) ||
    point === 0x2028 ||
    point === 0x2029 ||
    point === 0x200e ||
    point === 0x200f ||
    (point >= 0x202a && point <= 0x202e) ||
    (point >= 0x2066 && point <= 0x2069)
  )
}

function logged(value: string): string {
  return Array.from(value, (char) => {
    const point = char.codePointAt(0) ?? 0
    const named = shownAs[char]
    if (named !== undefined) return named
    return unsafeInLog(point) ? `\\u${point.toString(16).padStart(4, "0")}` : char
  }).join("")
}

export function logSender(write: (line: string) => void): Sender {
  return async (mail) => {
    write(
      `No mail service is set (SMTP_URL), so this mail to ${logged(mail.to)} is shown here instead. ${logged(mail.text.trim().split(/\n+/).join(" "))}`,
    )
  }
}
