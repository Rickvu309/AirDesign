import type { Mail, Sender } from "../platform/mail.js"
import type { Tell } from "./deck-share.js"
import { button, card, edge, ink, page, quiet, white } from "./share-mail-art.js"

export type ShareInvite = {
  readonly kind: "deck" | "template"
  readonly by: string
  readonly name: string
  readonly link: string
}

const sans = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif"

const copy = {
  someone: "Someone",
  subject: (by: string, name: string) => `${by} shared “${name}” with you`,
  deckBody: "Open the deck in AirDesign. Sign in with this email address to get access.",
  templateBody:
    "Open the template in AirDesign to use it for a new deck. Sign in with this email address to get access.",
  deckButton: "Open deck",
  templateButton: "Open template",
  fallback: "If the button doesn't work, open this link:",
  wordmark: "AirDesign",
} as const

function escaped(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;")
}

export function shareMail(to: string, invite: ShareInvite): Mail {
  const by = invite.by.trim() === "" ? copy.someone : invite.by
  const subject = copy.subject(by, invite.name)
  const body = invite.kind === "deck" ? copy.deckBody : copy.templateBody
  const action = invite.kind === "deck" ? copy.deckButton : copy.templateButton
  const href = escaped(invite.link)
  const text = [subject, "", body, "", invite.link, ""].join("\n")
  const html = `<!doctype html>
<html lang="en" dir="ltr">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <title>${escaped(subject)}</title>
  </head>
  <body style="margin: 0; padding: 40px 16px; background-color: ${page}; font-family: ${sans};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width: 520px; margin: 0 auto;">
      <tr><td style="padding: 0 4px 20px; font-size: 17px; line-height: 24px; font-weight: 700; color: ${ink};">${copy.wordmark}</td></tr>
      <tr>
        <td style="padding: 40px; background-color: ${card}; border: 1px solid ${edge}; border-radius: 16px;">
          <h1 style="margin: 0; font-size: 20px; line-height: 28px; font-weight: 600; color: ${ink};">${escaped(subject)}</h1>
          <p style="margin: 8px 0 24px; font-size: 15px; line-height: 22px; color: ${quiet};">${body}</p>
          <a href="${href}" target="_blank" style="display: inline-block; padding: 12px 20px; background-color: ${button}; border-radius: 10px; font-size: 15px; line-height: 20px; font-weight: 600; color: ${white}; text-decoration: none;">${action}</a>
          <p style="margin: 24px 0 0; font-size: 13px; line-height: 20px; color: ${quiet};">${copy.fallback}<br><a href="${href}" target="_blank" style="color: ${button}; word-break: break-all;">${href}</a></p>
        </td>
      </tr>
    </table>
  </body>
</html>
`
  return { to, subject, text, html }
}

export function mailTeller(send: Sender, publicOrigin: string): Tell {
  return async (to, invite) => {
    const link = `${publicOrigin}/${invite.kind === "deck" ? "s" : "t"}/${invite.id}`
    await send(shareMail(to, { ...invite, link })).catch(() => undefined)
  }
}
