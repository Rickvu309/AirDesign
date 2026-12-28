import { type NodeId, readNodeId, type Write } from "@airdesign/doom"
import * as z from "zod/v4"

import { decode, recordAnswer, wholeAnswer } from "./media-routes.js"
import { storedPictureInput } from "./stored-picture.js"
import { deckInput, inputRefusal, readInput } from "./wire.js"

export type ScreenPart = {
  readonly kind: "words" | "box" | "picture" | "group"
  readonly box: readonly [number, number, number, number]
  readonly text?: string
  readonly color?: string
  readonly parts?: readonly ScreenPart[]
}
export type ScreenParts = {
  readonly size: readonly [number, number]
  readonly parts: readonly ScreenPart[]
  readonly colors: readonly string[]
  readonly fonts: readonly string[]
}
type ScreenLayer = { readonly node: NodeId; readonly name: string }
export type SwappedScreen = {
  readonly writes: readonly Write[]
  readonly whole: boolean
  readonly changed: number
  readonly unsure: number
  readonly added: readonly ScreenLayer[]
  readonly gone: readonly string[]
  readonly kept: readonly string[]
  readonly lost: readonly string[]
  readonly out: readonly ScreenLayer[]
  readonly check: readonly ScreenLayer[]
  readonly message?: "out" | "maybe"
}

const nodeInput = z.string().transform((raw, ctx) => {
  const node = readNodeId(raw)
  if (node !== undefined) return node
  ctx.addIssue({ code: "custom" })
  return z.NEVER
})

export const readScreenSwap = readInput(
  z.strictObject({ deck: deckInput, sha256: storedPictureInput, node: nodeInput }),
  inputRefusal,
)

const texts = (raw: unknown) => Array.isArray(raw) && raw.every((each) => typeof each === "string")

const screenLayers = (raw: unknown) =>
  Array.isArray(raw) &&
  raw.every((each) => recordAnswer(each) && readNodeId(each.node) !== undefined && typeof each.name === "string")

const isWrite = (raw: unknown) =>
  recordAnswer(raw) && readNodeId(raw.node) !== undefined && typeof raw.prop === "string" && "value" in raw

const told: ReadonlySet<unknown> = new Set([undefined, "out", "maybe"])

const swapped = (raw: unknown): raw is SwappedScreen =>
  recordAnswer(raw) &&
  Array.isArray(raw.writes) &&
  raw.writes.every(isWrite) &&
  typeof raw.whole === "boolean" &&
  wholeAnswer(raw.changed) &&
  wholeAnswer(raw.unsure) &&
  [raw.gone, raw.kept, raw.lost].every(texts) &&
  [raw.added, raw.out, raw.check].every(screenLayers) &&
  told.has(raw.message)

const kinds: ReadonlySet<unknown> = new Set(["words", "box", "picture", "group"])

const isPart = (raw: unknown): boolean =>
  recordAnswer(raw) &&
  kinds.has(raw.kind) &&
  Array.isArray(raw.box) &&
  raw.box.length === 4 &&
  raw.box.every(Number.isFinite) &&
  (raw.parts === undefined || (Array.isArray(raw.parts) && raw.parts.every(isPart)))

const found = (raw: unknown): raw is ScreenParts =>
  recordAnswer(raw) &&
  Array.isArray(raw.size) &&
  raw.size.length === 2 &&
  raw.size.every(wholeAnswer) &&
  Array.isArray(raw.parts) &&
  raw.parts.every(isPart) &&
  [raw.colors, raw.fonts].every(texts)

export const screenAnswers = { swapped: decode(swapped), found: decode(found) }
