import * as doom from "@airdesign/doom"
import type { KeptPress, Queued } from "./doom-queue.js"
import { dropDeck } from "./device-sweep.js"
import { accountKey, finished, scoped, storeName, transaction } from "./device.js"
import { readFoldRows, writeFoldRows, type Written } from "./fold-rows.js"
import { readRange, signedIn } from "./store.js"

type KeptRole = "owner" | "can-edit" | "can-view"

const keptRoles: readonly unknown[] = ["owner", "can-edit", "can-view"]

export type Saved = { readonly fold?: doom.Doom; readonly queue: readonly Queued[]; readonly role?: KeptRole }

export type DoomStorage = {
  read(): Promise<Saved | undefined>
  write(changed: {
    readonly fold?: doom.Doom
    readonly queue?: readonly Queued[]
    readonly role?: KeptRole
  }): Promise<void>
  drop(): Promise<void>
}

export function keepDoom(storage: DoomStorage, keep: (kept: boolean) => void) {
  let saving: Promise<void> = Promise.resolve()
  let gone = false
  return {
    save(changed: Parameters<DoomStorage["write"]>[0]) {
      const wrote = gone
        ? Promise.resolve(true)
        : storage.write(changed).then(
            () => true,
            () => false,
          )
      saving = saving.then(() => wrote).then(keep)
      return saving
    },
    async written() {
      for (let at = saving; ; at = saving) {
        await at
        if (saving === at) return
      }
    },
    async leave() {
      gone = true
      saving = saving.then(() => storage.drop()).catch(() => undefined)
      await saving
      return "gone" as const
    },
  }
}

export const doomQueuePrefix = (deck: string): string => `${deck}\u0004queue\u0004`

const doomRoleKey = (deck: string): string => `${deck}\u0004role`

const stampLength = 11

const pairs = (raw: unknown): raw is readonly (readonly [doom.NodeId, unknown])[] =>
  Array.isArray(raw) && raw.every((pair) => Array.isArray(pair) && pair.length === 2 && typeof pair[0] === "string")

function readPress(raw: unknown): KeptPress | undefined {
  if (typeof raw !== "object" || raw === null) return undefined
  const { since, owned, measuredIn, lines } = raw as Partial<Record<keyof KeptPress, unknown>>
  if (typeof since !== "number" || !Number.isSafeInteger(since) || since < 0 || !Array.isArray(owned)) return undefined
  if (!owned.every((once) => typeof once === "string") || !pairs(measuredIn) || !pairs(lines)) return undefined
  const frames = measuredIn as readonly (readonly [doom.NodeId, doom.NodeId | null])[]
  if (!frames.every(([, frame]) => frame === null || typeof frame === "string")) return undefined
  return { since: doom.rev(since), owned: owned as readonly string[], measuredIn: frames, lines }
}

function readQueued(raw: unknown): Queued | undefined {
  if (typeof raw !== "object" || raw === null) return undefined
  const { edit, after, follows, afterRead, pressed } = raw as {
    edit?: doom.Edit
    after?: unknown
    follows?: unknown
    afterRead?: unknown
    pressed?: unknown
  }
  if (edit === undefined || typeof edit.once !== "string" || !Array.isArray(edit.writes)) return undefined
  if (
    !Array.isArray(after) ||
    after.length !== edit.writes.length ||
    !after.every((once): once is string | null => once === null || typeof once === "string")
  )
    return undefined
  const press = readPress(pressed)
  const queued = {
    edit,
    after,
    ...(typeof follows === "string" ? { follows } : {}),
    ...(press === undefined ? {} : { pressed: press }),
  }
  if (edit.readBase === undefined) return queued
  if (
    !Number.isSafeInteger(edit.readBase) ||
    !Array.isArray(afterRead) ||
    edit.readBase < afterRead.length ||
    !afterRead.every((once): once is string => typeof once === "string")
  )
    return undefined
  return { ...queued, afterRead }
}

export function deviceStorage(deck: string, now: () => number = Date.now): DoomStorage {
  const prefix = doomQueuePrefix(deck)
  const rows = new Map<string, { readonly key: string; readonly queued: Queued }>()
  let latest = 0
  let written: Written | undefined
  let opening: Promise<unknown> = Promise.resolve()
  let folded: Promise<unknown> = Promise.resolve()
  let unsure = false

  const keyFor = (once: string): string => {
    latest = Math.max(now(), latest + 1)
    return `${prefix}${latest.toString(36).padStart(stampLength, "0")}\u0004${once}`
  }

  async function begin({ fold, queue, role }: Parameters<DoomStorage["write"]>[0]): Promise<() => Promise<void>> {
    const puts: { readonly key: string; readonly value: unknown }[] = []
    const drops: string[] = []
    const whole = unsure && queue !== undefined
    if (queue !== undefined) {
      const kept = new Set(queue.map((each) => each.edit.once))
      if (whole) rows.clear()
      for (const [once, { key }] of rows)
        if (!kept.has(once)) {
          drops.push(key)
          rows.delete(once)
        }
      for (const queued of queue) {
        const row = rows.get(queued.edit.once)
        if (row?.queued === queued) continue
        const key = row?.key ?? keyFor(queued.edit.once)
        rows.set(queued.edit.once, { key, queued })
        puts.push({ key, value: queued })
      }
    }
    if (role !== undefined) puts.push({ key: doomRoleKey(deck), value: role })
    if (fold === undefined && puts.length === 0 && drops.length === 0 && !whole) return () => Promise.resolve()
    if (whole) unsure = false
    const account = signedIn()
    const writing = await transaction("readwrite").catch((error: unknown) => {
      unsure = true
      throw error
    })
    const store = writing.objectStore(storeName)
    if (whole) store.delete(IDBKeyRange.bound(scoped(account, prefix), scoped(account, `${prefix}\uffff`)))
    for (const key of drops) store.delete(scoped(account, key))
    for (const { key, value } of puts) store.put(value, scoped(account, key))
    const kept = fold === undefined ? undefined : writeFoldRows(store, account, deck, written, fold)
    if (kept === undefined) writing.commit()
    return () =>
      finished(writing, () => undefined).then(
        () => {
          if (kept !== undefined) written = kept()
        },
        (error: unknown) => {
          unsure = true
          throw error
        },
      )
  }

  return {
    async read() {
      const account = accountKey()
      if (account === undefined) return undefined
      const [copy, kept, roles] = await Promise.all([
        readFoldRows(account, deck),
        readRange(prefix),
        readRange(doomRoleKey(deck)),
      ])
      const role = roles.find(({ key }) => key === doomRoleKey(deck))?.value
      written = copy
      const fold = copy?.fold
      const queue: Queued[] = []
      for (const { key, value } of kept) {
        latest = Math.max(latest, Number.parseInt(key.slice(prefix.length, prefix.length + stampLength), 36) || 0)
        const queued = readQueued(value)
        if (queued === undefined || rows.has(queued.edit.once)) continue
        rows.set(queued.edit.once, { key, queued })
        queue.push(queued)
      }
      if (fold === undefined && queue.length === 0) return undefined
      return {
        ...(fold === undefined ? {} : { fold }),
        queue,
        ...(keptRoles.includes(role) ? { role: role as KeptRole } : {}),
      }
    },
    write(changed) {
      const before = changed.fold === undefined ? undefined : folded
      const started = opening.then(() => before).then(() => begin(changed))
      opening = started.catch(() => undefined)
      const done = started.then((finish) => finish())
      if (changed.fold !== undefined) folded = done.catch(() => undefined)
      return done
    },
    async drop() {
      rows.clear()
      unsure = false
      written = undefined
      await dropDeck(deck)
    },
  }
}

export function memoryStorage(): DoomStorage & { readonly saved: () => Saved | undefined } {
  let saved: Saved | undefined
  return {
    saved: () => saved,
    async read() {
      return saved
    },
    async write({ fold, queue, role }) {
      const next = fold ?? saved?.fold
      const kept = role ?? saved?.role
      saved = {
        ...(next === undefined ? {} : { fold: next }),
        queue: queue ?? saved?.queue ?? [],
        ...(kept === undefined ? {} : { role: kept }),
      }
    },
    async drop() {
      saved = undefined
    },
  }
}
