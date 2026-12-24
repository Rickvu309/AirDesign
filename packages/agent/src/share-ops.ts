import { readShareAsk, templateLimits, type DeckId, type ShareAsk, type ShareVerb } from "@airdesign/catalog"

import * as doom from "@airdesign/doom"

import { refused } from "./answer.js"
import type { Shared } from "./deck-host.js"
import { templateMissing, type TemplateOpAnswer } from "./template-ops.js"
import type { AccountContext, AccountHost } from "./operation.js"
import { pageHasNoPresent, presents } from "./page-refusals.js"

const shareOwnerOnly =
  "Only the owner can change who has access, change a template's access, or publish it. Ask the owner to do it."

const personWidens =
  "Only the person can let more people see a deck or template. They do it in the editor with Share, or with Present for a present link. Nothing changed: tell them what to share and with whom."

function widens(ask: ShareAsk): boolean {
  if (ask.verb === "share") return true
  if (ask.verb === "shareLink") return ask.access !== "restricted"
  if (ask.verb === "presentLink") return ask.on
  if (ask.verb === "templateAccess") return ask.visibility !== "restricted"
  if (ask.verb === "publishTemplate") return ask.visibility !== undefined && ask.visibility !== "restricted"
  return false
}

async function wideningRefused(host: AccountHost, ask: ShareAsk, open: DeckId | undefined) {
  const deck = ask.verb === "presentLink" ? (ask.deck ?? open) : undefined
  const opened = deck === undefined ? undefined : await host.open(deck)
  return opened?.ok === true && !presents(opened.fold)
    ? refused("field", { note: pageHasNoPresent })
    : refused("person", { note: personWidens })
}

const whichOne = "Send either deck or template, not both. Leave both out to mean the deck this call opened."
const needsDeck = "Send deck, or call this with a deck open."
const needsRole = 'A deck share needs role: "can-view" or "can-edit".'
const noRole = "A template has one role, can use, so send no role."
const notYou = "Share with someone other than the owner."
const weekUsed =
  "This account has hit this week's Aira limit, and making a template uses Aira. Its weekly usage resets on Monday at 00:00 UTC. Tell the person, and make the template then."
const madeTooOften = "This account made ten templates in the last hour. Make the next one later."
const full = `This has reached the most people it can be shared with: ${String(templateLimits.people)}.`
const nestedTooDeep = `This deck holds layers more than ${String(doom.limits.depth)} frames deep, so no template was made. Move those layers out of their frames or ungroup some frames, then make the template again.`
const templateTooLarge = `This deck holds more than ${String(Math.round(doom.limits.deckBytes / 1_000_000))} MB of layers, so no template was made, published or used. Continue in a new deck, and tell the person.`
const firstSlidePictures =
  "The pictures on the template's first slide add up to more than one full-size picture, which the template gallery shows to everyone who browses it, so nothing was published. Use fewer or smaller pictures on the first slide, then publish again."

function aimed(ask: ShareAsk, open: DeckId | undefined): ShareAsk | string {
  if (ask.verb === "templateAccess" || ask.verb === "publishTemplate") return ask
  if (ask.verb === "makeTemplate" || ask.verb === "presentLink") {
    const deck = ask.deck ?? open
    return deck === undefined ? needsDeck : { ...ask, deck }
  }
  const template = "template" in ask ? ask.template : undefined
  if (template !== undefined && ask.deck !== undefined) return whichOne
  if (ask.verb === "share" && template !== undefined && ask.role !== undefined) return noRole
  if (template !== undefined) return ask
  const deck = ask.deck ?? open
  if (deck === undefined) return needsDeck
  if (ask.verb === "share" && ask.role === undefined) return needsRole
  return { ...ask, deck }
}

function refusedShare(failed: Extract<Shared, { ok: false }>, verb: ShareVerb) {
  if (failed.refusal === "owner") return refused("owner", { note: shareOwnerOnly })
  if (failed.refusal === "missing") return refused("field", { field: "template", note: templateMissing })
  if (failed.refusal === "limit") return refused("limit", { note: verb === "makeTemplate" ? madeTooOften : full })
  if (failed.refusal === "allowance") return refused("limit", { note: weekUsed })
  if (failed.refusal === "pictures") return refused("limit", { note: firstSlidePictures })
  if (failed.refusal === "nested") return refused("limit", { note: nestedTooDeep })
  if (failed.refusal === "large") return refused("limit", { note: templateTooLarge })
  if (failed.refusal === "field" && verb === "presentLink") return refused("field", { note: pageHasNoPresent })
  if (failed.refusal === "field") return refused("field", { field: "email", note: notYou })
  if (failed.refusal === "deck") return refused("deck")
  return refused("store")
}

async function runShareOp(
  host: AccountHost,
  verb: ShareVerb,
  fields: unknown,
  open: DeckId | undefined,
): Promise<TemplateOpAnswer> {
  const read = readShareAsk(verb, fields === undefined ? {} : fields)
  if (!read.ok) {
    const { ok: _ok, refusal, ...detail } = read
    return { ok: false, answer: refused(refusal, detail) }
  }
  if (widens(read.ask)) return { ok: false, answer: await wideningRefused(host, read.ask, open) }
  const ask = aimed(read.ask, open)
  if (typeof ask === "string") return { ok: false, answer: refused("field", { note: ask }) }
  if (host.sharing === undefined) return { ok: false, answer: refused("store") }
  const done = await host.sharing(ask)
  return done.ok ? { ok: true, value: done.value } : { ok: false, answer: refusedShare(done, verb) }
}

export async function sharedBy(at: AccountContext, verb: ShareVerb, fields: unknown) {
  const done = await runShareOp(at.host, verb, fields, at.deck)
  if (!done.ok) return at.refuse(done.answer)
  if (verb !== "people") at.shared()
  return done.value
}
