import { refusalCopy, type EditRefusal, type DoomRefusal } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { DeckHost } from "./deck-host.js"

export type Answer = {
  readonly ok: boolean
  readonly fields: Readonly<Record<string, unknown>>
  readonly screenshots: readonly string[]
}

const refusalWords = {
  field:
    "A field is missing, unknown or the wrong form. Send only the fields the input schema lists, each in its described form.",
  deck: "This session can reach no deck with this id. airdesign_get_app_state lists the decks you own.",
  owner: "This deck belongs to another account. Work only on decks this account owns.",
  limit: "A value, the deck or a slide is over its limit: the words of a layer, the layers of the deck, or its slides.",
  kind: "An operation moves a layer into itself or into a layer that cannot hold it.",
  dead: "A layer or slide you named is not in the deck, or an earlier operation in this call removed it. For a move, that includes a frame above the frame you move the layer into. get() lists the ids.",
  stale: "The deck changed while the call ran. Read it with get in a separate call, then revise your edit.",
  "person-protected":
    "A person or another run changed this layer during your run, so it is closed to you, and nothing landed. Leave it, or read it again and send the edit without runId to start a new run.",
  "run-fenced":
    "That run has stopped, never started, or is another agent's, and nothing landed. Send the call without runId to start a new run.",
  "last-slide":
    "A deck keeps at least one slide, so nothing landed. Leave one slide in the deck, or add the new slide in the same call.",
  person: "Only the person can do this, in the editor, and nothing changed.",
  payload: "The deck is too large for this call, and nothing landed.",
  full: "This account keeps as many decks or as much as this server allows, so nothing landed. Tell the person: moving decks they no longer need to Trash and deleting them for good makes room.",
  store: "The deck could not be read or saved, and nothing changed. Send the call again.",
  fonts:
    "A frame you set to layout none holds words AirDesign could not measure, so its layers could not stay where they are painted, and nothing landed. If the answer names characters, set those layers in a font AirDesign serves that covers them; otherwise send the call again.",
} as const satisfies Partial<Record<EditRefusal, string>>

type Refused = keyof typeof refusalWords

const doomCodes = {
  shape: "field",
  limit: "limit",
  cycle: "kind",
  person: "person-protected",
  missing: "dead",
  stale: "stale",
  "run-fenced": "run-fenced",
  "last-slide": "last-slide",
} as const satisfies Record<doom.Refusal["refused"], Refused>

const hostCodes = {
  session: "owner",
  field: "field",
  deck: "deck",
  owner: "owner",
  payload: "payload",
  cursor: "field",
  size: "payload",
  stale: "stale",
  server: "store",
  expired: "run-fenced",
  newer: "store",
  limit: "full",
  large: "limit",
} as const satisfies Record<Exclude<DoomRefusal["refusal"], "edit">, Refused>

export function told(ok: boolean, fields: Readonly<Record<string, unknown>>): Answer {
  return { ok, fields, screenshots: [] }
}

export function answered(note: string, fields: Readonly<Record<string, unknown>>): Answer {
  return told(true, { ...fields, note })
}

export async function unadmitted(host: DeckHost, kind: "tool" | "deck"): Promise<Answer | undefined> {
  try {
    const admission = await host.admit(kind)
    return admission.ok ? undefined : told(false, { ok: false, refusal: "rate", note: admission.text })
  } catch {
    return refused("store")
  }
}

type Where = {
  readonly change?: string
  readonly at?: number
  readonly field?: string
  readonly node?: string
  readonly prop?: string
}

function whereWords(where: Where): string {
  const change =
    where.at === undefined
      ? ""
      : `Change ${String(where.at + 1)}${where.change === undefined ? "" : ` (${where.change})`}`
  const named = [
    ...(where.field === undefined ? [] : [`field ${where.field}`]),
    ...(where.node === undefined ? [] : [`layer ${where.node}`]),
    ...(where.prop === undefined ? [] : [`property ${where.prop}`]),
  ].join(", ")
  return [change, named].filter((part) => part !== "").join(": ")
}

function fieldNote(fault: unknown, form: unknown, needs: unknown): string | undefined {
  if (fault === "needs" || (typeof needs === "string" && needs !== "")) {
    return typeof needs === "string" && needs !== "" ? `Needs ${needs}.` : undefined
  }
  const problem = fault === "missing" || fault === "unknown" ? fault : fault === "form" ? "the wrong form" : undefined
  if (problem === undefined) return undefined
  const sentence = `${problem[0]!.toUpperCase()}${problem.slice(1)}.`
  return typeof form === "string" && form !== "" ? `${sentence} Accepted form: ${form}` : sentence
}

export function refused(code: Refused, more: Where & Readonly<Record<string, unknown>> = {}): Answer {
  const where = whereWords(more)
  const specific =
    more.fault !== undefined || more.needs !== undefined
      ? fieldNote(more.fault, more.form, more.needs)
      : typeof more.form === "string"
        ? more.form
        : undefined
  const words = specific ?? (typeof more.note === "string" ? more.note : refusalWords[code])
  return told(false, {
    ok: false,
    refusal: code,
    ...more,
    note: where === "" ? words : `${where}. ${words}`,
  })
}

export function doomRefused(refusal: doom.IntentRefusal | doom.Refusal, more: Readonly<Record<string, unknown>> = {}) {
  return refused(doomCodes[refusal.refused], {
    refused: refusal.refused,
    ...("change" in refusal ? { change: refusal.change } : {}),
    ...("at" in refusal && refusal.at !== undefined ? { at: refusal.at } : {}),
    ...("field" in refusal && refusal.field !== undefined ? { field: refusal.field } : {}),
    ...("fault" in refusal && refusal.fault !== undefined ? { fault: refusal.fault } : {}),
    ...("kind" in refusal && refusal.kind !== undefined ? { kind: refusal.kind } : {}),
    ...refusalCopy(refusal),
    ...(refusal.node === undefined ? {} : { node: refusal.node }),
    ...(refusal.prop === undefined ? {} : { prop: refusal.prop }),
    ...more,
  })
}

const deckFull = "This deck is full, so nothing landed. Only its owner can change it now. Tell the person."
const deckTooLarge = `This deck holds more than ${String(Math.round(doom.limits.deckBytes / 1_000_000))} MB of layers, more than an agent can read or change at once, so nothing was read or changed. Continue in a new deck, and tell the person.`
export const sizeFull = "This deck is full, so nothing landed. Continue in a new deck, and tell the person."

export function hostRefused(refusal: DoomRefusal): Answer {
  if (refusal.refusal === "large") return refused("limit", { note: deckTooLarge })
  if (refusal.refusal !== "edit") return refused(hostCodes[refusal.refusal])
  if (refusal.field === "account") return refused("full")
  if (refusal.field === "deck") return refused("limit", { note: deckFull })
  if (refusal.field === "size") return refused("limit", { note: sizeFull })
  return doomRefused(refusal)
}
