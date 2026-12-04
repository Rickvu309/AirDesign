import { deckRoutes } from "@airdesign/catalog"
import { accountKey } from "./device.js"
import { post } from "./doom-remote.js"
import { readSlot, swapSlot, writeSlot } from "./store.js"
import { pageShelf, type Shelf } from "./shelf.js"

const on = "starred"
const slot = "\u0003star"
const shelfPrefix = "airdesign:queued:"

type Mark = { readonly shelf: Shelf; readonly at: string; readonly value: string }

const sending = new Map<string, Promise<{ readonly ok: boolean }>>()

const key = (deck: string) => `${deck}${slot}`

async function sendStar(deck: string, value: string): Promise<boolean> {
  return deckRoutes.star.result(await post(deckRoutes.star.path, { deck, starred: value === on })).ok
}

async function send(deck: string): Promise<{ readonly ok: boolean }> {
  try {
    const value = await readSlot(key(deck))
    if (typeof value !== "string") return { ok: true }
    if (!(await sendStar(deck, value))) return { ok: false }
    if ((await readSlot(key(deck))) === value) await writeSlot(key(deck), false)
    return { ok: true }
  } catch {
    return { ok: false }
  }
}

function flushStar(deck: string): Promise<{ readonly ok: boolean }> {
  const run = (sending.get(key(deck)) ?? Promise.resolve({ ok: true })).then(() => send(deck))
  sending.set(key(deck), run)
  return run
}

async function queuedStar(deck: string): Promise<boolean | undefined> {
  const value = await readSlot(key(deck))
  return typeof value === "string" ? value === on : undefined
}

function shelvedAt(shelf: Shelf, at: string): string | undefined {
  try {
    return shelf.getItem(at) ?? undefined
  } catch {
    return undefined
  }
}

function shelve(shelf: Shelf | undefined, at: string | undefined, value: string): Mark | undefined {
  if (shelf === undefined || at === undefined) return undefined
  try {
    shelf.setItem(at, value)
    return { shelf, at, value }
  } catch {
    return undefined
  }
}

function holds(mark: Mark): boolean {
  return shelvedAt(mark.shelf, mark.at) === mark.value
}

function release(mark: Mark | undefined): void {
  if (mark === undefined) return
  try {
    if (holds(mark)) mark.shelf.removeItem(mark.at)
  } catch {
    return
  }
}

async function keepValue(deck: string, mark: Mark | undefined, value: string): Promise<void> {
  await swapSlot(key(deck), value, () => mark === undefined || holds(mark))
  release(mark)
}

export async function starDeck(deck: string, starred: boolean): Promise<{ readonly ok: boolean }> {
  const value = starred ? on : "unstarred"
  const account = accountKey()
  const mark = shelve(pageShelf(), account === undefined ? undefined : `${shelfPrefix}${account}:${key(deck)}`, value)
  await keepValue(deck, mark, value)
  return flushStar(deck)
}

function ownKeys(shelf: Shelf, prefix: string): string[] {
  try {
    return Array.from({ length: shelf.length }, (_, at) => shelf.key(at)).filter(
      (each): each is string => each?.startsWith(prefix) === true,
    )
  } catch {
    return []
  }
}

async function keepShelved(shelf: Shelf | undefined = pageShelf()): Promise<void> {
  const account = accountKey()
  if (shelf === undefined || account === undefined) return
  const prefix = `${shelfPrefix}${account}:`
  for (const at of ownKeys(shelf, prefix)) {
    const value = shelvedAt(shelf, at)
    if (!at.endsWith(slot) || value === undefined) continue
    const deck = at.slice(prefix.length, at.length - slot.length)
    await keepValue(deck, { shelf, at, value }, value).catch(() => undefined)
  }
}

let keeping: Promise<void> | undefined

function keepQueued(): Promise<void> {
  keeping ??= keepShelved().finally(() => {
    keeping = undefined
  })
  return keeping
}

export async function sendQueued(decks: readonly string[]): Promise<ReadonlyMap<string, boolean>> {
  await keepQueued()
  const queued = await Promise.all(decks.map(async (deck) => [deck, await queuedStar(deck)] as const))
  const held = new Map(queued.filter((entry): entry is readonly [string, boolean] => entry[1] !== undefined))
  for (const deck of held.keys()) void flushStar(deck)
  return held
}

export function dropShelvedQueue(
  account: string | undefined,
  deck?: string,
  shelf: Shelf | undefined = pageShelf(),
): void {
  if (shelf === undefined || account === undefined) return
  const prefix = `${shelfPrefix}${account}:`
  for (const at of ownKeys(shelf, prefix)) {
    if (deck !== undefined && !at.slice(prefix.length).startsWith(`${deck}\u0003`)) continue
    try {
      shelf.removeItem(at)
    } catch {
      return
    }
  }
}
