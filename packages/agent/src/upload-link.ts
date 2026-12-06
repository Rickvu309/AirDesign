import { readNoFields, type DeckId } from "@airdesign/catalog"

import { refused } from "./answer.js"
import type { DeckHost } from "./deck-host.js"
import type { TemplateOpAnswer } from "./template-ops.js"

export const uploadVerb = "uploadLink"

const takesNothing = "uploadLink takes no fields. It makes a link for the deck this call opened."
const viewOnly = "You can view this deck but not edit it, so you cannot add images to it."
const how =
  "POST one file per request to url before it expires, such as curl --data-binary @photo.png '<url>'. Each answer's image is a hash: use fill: { image: <hash> }."

export async function runUploadLink(host: DeckHost, deck: DeckId, fields: unknown): Promise<TemplateOpAnswer> {
  if (fields !== undefined && !readNoFields(fields).ok)
    return { ok: false, answer: refused("field", { note: takesNothing }) }
  const link = host.uploadLink === undefined ? undefined : await host.uploadLink(deck)
  if (link === undefined || (!link.ok && link.refusal === "server")) return { ok: false, answer: refused("store") }
  if (!link.ok) return { ok: false, answer: refused("owner", { note: viewOnly }) }
  return { ok: true, value: { url: link.url, expires: link.expires, how } }
}
