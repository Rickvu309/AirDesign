import { limits } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import * as z from "zod/v4"

import { newerAnswer, newerFormat } from "./deck-format.js"
import { nextInput } from "./next-edits.js"
import { readSlideScreenshots, type SlideScreenshots } from "./slide-screenshots-wire.js"
import {
  type DeckId,
  deckInput,
  inputRefusal,
  readCapture,
  readInput,
  readMediaRequest,
  recordOf,
  wholeInput,
} from "./wire.js"
import { offeredProducts } from "./products.js"
import { readStoredPicture } from "./stored-picture.js"

export const doomRefusals = [
  "session",
  "field",
  "deck",
  "owner",
  "payload",
  "cursor",
  "size",
  "stale",
  "server",
  "expired",
  "newer",
  "limit",
  "large",
] as const

export type DoomRefusal =
  | { readonly ok: false; readonly refusal: (typeof doomRefusals)[number] }
  | {
      readonly ok: false
      readonly refusal: "edit"
      readonly refused: doom.Refusal["refused"]
      readonly node?: doom.NodeId
      readonly prop?: doom.WriteKey
      readonly field?: string
    }

export type DoomResult<Value> = ({ readonly ok: true } & Value) | DoomRefusal
export type DoomOpened = DoomResult<{
  readonly deck: DeckId
  readonly rev: number
  readonly fold: doom.Doom
  readonly role?: "owner" | "can-edit" | "can-view"
}>
export type DoomLanded = DoomResult<{ readonly deck: DeckId; readonly rev: number; readonly next?: true }>
export type DoomScreenshotsKept = DoomResult<{ readonly deck: DeckId; readonly missing: readonly doom.NodeId[] }>
export type DoomCaught = DoomResult<{
  readonly deck: DeckId
  readonly rev: number
  readonly edits: readonly unknown[]
  readonly screenshots?: true
  readonly role?: "owner" | "can-edit" | "can-view"
}>

export type DoomUndoneTurn = {
  readonly edit: unknown
  readonly replaced: readonly unknown[]
  readonly inserts: readonly unknown[]
  readonly expired: boolean
}

type RunRead = { readonly from: string | null; readonly template: boolean; readonly readers: number | null }

export type DoomRunTimes = DoomResult<{
  readonly deck: DeckId
  readonly times: Readonly<Record<string, string>>
  readonly reads: Readonly<Record<string, RunRead>>
}>

export type DoomRan = DoomResult<{
  readonly deck: DeckId
  readonly rev: number
  readonly edits: readonly unknown[]
  readonly replaced: readonly unknown[]
  readonly undone?: DoomUndoneTurn
}>

export const screenshotsWantedMilliseconds = 120_000

const payload: DoomRefusal = { ok: false, refusal: "payload" }
const again: DoomRefusal = { ok: false, refusal: "server" }
const refusedKinds: readonly string[] = doom.refusalKinds

const editInput = z.record(z.string(), z.unknown())

export const readDoomEdit = readInput(
  z.strictObject({ deck: deckInput, edit: editInput, next: nextInput(editInput).optional() }),
  inputRefusal,
)

export const askedOncesLimit = 10_000
export const heldNodesLimit = 10_000

const nodeInput = z.string().transform((raw, ctx) => {
  const node = doom.readNodeId(raw)
  if (node !== undefined) return node
  ctx.issues.push({ code: "custom", message: "node id", input: raw })
  return z.NEVER
})

const readDoomOpen = readInput(
  z.strictObject({
    deck: deckInput,
    trashed: z.literal(true).optional(),
    onces: z.array(z.string().min(1).max(limits.clientName)).max(askedOncesLimit).readonly().optional(),
    after: wholeInput.optional(),
    held: z.array(nodeInput).max(heldNodesLimit).readonly().optional(),
  }),
  inputRefusal,
)
const selectionInput = z.strictObject({ slide: nodeInput, ids: z.array(nodeInput).max(limits.elements).readonly() })
export type TabSelection = Readonly<z.infer<typeof selectionInput>>

export const readDoomSince = readInput(
  z.strictObject({
    deck: deckInput,
    rev: wholeInput,
    wait: z.boolean().optional(),
    screenshots: z.boolean().optional(),
    selection: selectionInput.optional(),
    role: z.enum(["owner", "can-edit", "can-view"]).optional(),
  }),
  inputRefusal,
)

const readDoomRun = readInput(
  z.strictObject({ deck: deckInput, run: z.string().min(1).max(limits.clientName) }),
  inputRefusal,
)

export const runTimesLimit = 100

const readDoomRuns = readInput(
  z.strictObject({
    deck: deckInput,
    runs: z.array(z.string().min(1).max(limits.clientName)).max(runTimesLimit).readonly(),
  }),
  inputRefusal,
)

export const readDoomScreenshots = readInput(
  z.strictObject({
    deck: deckInput,
    rev: wholeInput,
    screenshots: z.unknown().transform((raw, ctx): SlideScreenshots => {
      const read = readSlideScreenshots(raw)
      if (read === undefined) ctx.issues.push({ code: "custom", message: "screenshots", input: raw })
      return read ?? { keys: [], images: [] }
    }),
  }),
  inputRefusal,
)

const whole = (raw: unknown): raw is number => typeof raw === "number" && Number.isSafeInteger(raw) && raw >= 0

function refusalOf(body: Record<string, unknown>): DoomRefusal {
  const { refusal } = body
  if (refusal === "edit") {
    const { refused, node, prop, field } = body
    if (typeof refused !== "string" || !refusedKinds.includes(refused)) return again
    return {
      ok: false,
      refusal: "edit",
      refused: refused as doom.Refusal["refused"],
      ...(typeof node === "string" ? { node: node as doom.NodeId } : {}),
      ...(typeof prop === "string" ? { prop: prop as doom.WriteKey } : {}),
      ...(field === "account" || field === "deck" || field === "size" ? { field } : {}),
    }
  }
  return typeof refusal === "string" && (doomRefusals as readonly string[]).includes(refusal)
    ? { ok: false, refusal: refusal as (typeof doomRefusals)[number] }
    : again
}

function decode<Value>(
  value: (body: Record<string, unknown>, deck: DeckId) => Value | undefined,
): (raw: unknown) => DoomResult<Value> {
  return (raw) => {
    const body = recordOf(raw)
    if (body === undefined) return payload
    if (newerFormat(body)) return newerAnswer
    if (body.ok === false) return refusalOf(body)
    const deck = readCapture({ deck: body.deck })
    if (body.ok !== true || !deck.ok) return payload
    const read = value(body, deck.deck)
    return read === undefined ? payload : { ok: true, ...read }
  }
}

const openRoles = ["owner", "can-edit", "can-view"] as const
type OpenRole = (typeof openRoles)[number]

function roleOf(raw: unknown): { readonly role?: OpenRole } {
  const role = openRoles.find((known) => known === raw)
  return role === undefined ? {} : { role }
}

const opened = decode((body, deck) => {
  const fold = doom.readFold(body.fold)
  if (!whole(body.rev) || fold === undefined || fold.rev !== body.rev) return undefined
  const role = openRoles.find((known) => known === body.role)
  return role === undefined ? { deck, rev: body.rev, fold } : { deck, rev: body.rev, fold, role }
})

const landed = decode((body, deck) =>
  whole(body.rev) ? { deck, rev: body.rev, ...(body.next === true ? { next: true as const } : {}) } : undefined,
)

const caught = decode((body, deck) =>
  whole(body.rev) && Array.isArray(body.edits)
    ? {
        deck,
        rev: body.rev,
        edits: body.edits as unknown[],
        ...(body.screenshots === true ? { screenshots: true as const } : {}),
        ...roleOf(body.role),
      }
    : undefined,
)

function undoneTurn(raw: unknown): DoomUndoneTurn | undefined {
  if (typeof raw !== "object" || raw === null) return undefined
  const { edit, replaced, inserts, expired } = raw as Record<string, unknown>
  return Array.isArray(replaced) && Array.isArray(inserts) && typeof expired === "boolean"
    ? { edit, replaced, inserts, expired }
    : undefined
}

const ran = decode((body, deck) => {
  if (!whole(body.rev) || !Array.isArray(body.edits) || !Array.isArray(body.replaced)) return undefined
  if (body.replaced.length !== body.edits.length) return undefined
  const undone = undoneTurn(body.undone)
  const answer = { deck, rev: body.rev, edits: body.edits as unknown[], replaced: body.replaced as unknown[] }
  return undone === undefined ? answer : { ...answer, undone }
})

const runRead = (raw: unknown): RunRead | undefined => {
  const read = recordOf(raw)
  if (read === undefined || (typeof read.from !== "string" && read.from !== null)) return undefined
  const readers = read.readers === null || (Number.isInteger(read.readers) && Number(read.readers) >= 1)
  return readers
    ? { from: read.from as string | null, template: read.template === true, readers: read.readers as number | null }
    : undefined
}

const runTimes = decode((body, deck) => {
  const times = recordOf(body.times)
  if (times === undefined || Object.values(times).some((at) => typeof at !== "string" || Number.isNaN(Date.parse(at))))
    return undefined
  const reads = Object.entries(recordOf(body.reads) ?? {}).flatMap(([run, raw]) => {
    const read = runRead(raw)
    return read === undefined ? [] : [[run, read] as const]
  })
  return { deck, times: times as Record<string, string>, reads: Object.fromEntries(reads) }
})

const screenshotsKept = decode((body, deck) =>
  Array.isArray(body.missing) && body.missing.every((each) => doom.readNodeId(each) !== undefined)
    ? { deck, missing: body.missing as doom.NodeId[] }
    : undefined,
)

const readDoomCreate = readInput(
  z.strictObject({
    deck: deckInput,
    source: z.enum(["web", "aira"]).optional(),
    product: z.enum(offeredProducts).optional(),
    format: z.string().optional(),
  }),
  inputRefusal,
)

export const doomRoutes = {
  create: { path: "/doom/create", read: readDoomCreate, result: opened },
  open: { path: "/doom/open", read: readDoomOpen, result: opened },
  edit: { path: "/doom/edit", read: readDoomEdit, result: landed },
  since: { path: "/doom/since", read: readDoomSince, result: caught },
  screenshots: { path: "/doom/screenshots", read: readDoomScreenshots, result: screenshotsKept },
  run: { path: "/doom/run", read: readDoomRun, result: ran },
  runs: { path: "/doom/runs", read: readDoomRuns, result: runTimes },
} as const

const mediaBytes = decode((body, deck) => {
  const sha256 = readStoredPicture(body.sha256)
  return sha256 !== undefined && typeof body.data === "string" ? { deck, sha256, data: body.data } : undefined
})

export const viewMedia = { read: readMediaRequest, result: mediaBytes } as const

export const viewTools = {
  open: "airdesign_view_open",
  since: "airdesign_view_since",
  screenshots: "airdesign_view_screenshots",
  media: "airdesign_view_media",
} as const satisfies Partial<Record<keyof typeof doomRoutes | "media", string>>

export const doomPaths: readonly string[] = Object.values(doomRoutes).map((route) => route.path)
