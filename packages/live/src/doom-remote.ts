import {
  readDeckId,
  doomRoutes,
  formatHeaders,
  reloadHeader,
  type DeckId,
  type DoomCaught,
  type DoomLanded,
  type DoomScreenshotsKept,
  type DoomOpened,
  type DoomRan,
  type DoomRunTimes,
  type SlideScreenshots,
  type TabSelection,
} from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { answerLimits } from "./answer-limit.js"
import { staleBuild } from "./stale-build.js"

export type DoomRemote = {
  create(body: { readonly deck: string; readonly source?: "aira" }): Promise<DoomOpened>
  open(body: {
    readonly deck: string
    readonly trashed?: true
    readonly onces?: readonly string[]
    readonly after?: number
    readonly held?: readonly string[]
  }): Promise<DoomOpened>
  edit(body: { readonly deck: string; readonly edit: doom.Edit }): Promise<DoomLanded>
  since(
    body: {
      readonly deck: string
      readonly rev: number
      readonly wait?: boolean
      readonly screenshots?: boolean
      readonly selection?: TabSelection
      readonly role?: "owner" | "can-edit" | "can-view"
    },
    signal?: AbortSignal,
  ): Promise<DoomCaught>
  run?(body: { readonly deck: string; readonly run: string }): Promise<DoomRan>
  runs?(body: { readonly deck: string; readonly runs: readonly string[] }): Promise<DoomRunTimes>
  screenshots?(body: {
    readonly deck: string
    readonly rev: number
    readonly screenshots: SlideScreenshots
  }): Promise<DoomScreenshotsKept>
}

export class FailedAnswer extends TypeError {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
  }
}

const heardAlong = ({ body, headers }: Response, heard: () => void) =>
  new Response(
    body?.pipeThrough(
      new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
        transform(piece, along) {
          heard()
          along.enqueue(piece)
        },
      }),
    ),
    { headers },
  )

export const post = (path: string, body: unknown, signal?: AbortSignal) => send(path, JSON.stringify(body), signal)

async function send(path: string, body: string, signal?: AbortSignal, heard?: () => void): Promise<unknown> {
  const response = await fetch(path, {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json", ...formatHeaders },
    body,
    ...(signal === undefined ? {} : { signal }),
  })
  staleBuild.heard(response.headers.get(reloadHeader))
  if (response.status === 401) return { ok: false, refusal: "session" }
  if (response.status >= 500)
    throw new FailedAnswer(`AirDesign did not answer: ${String(response.status)}`, response.status)
  heard?.()
  const answer: unknown = await (heard === undefined ? response : heardAlong(response, heard))
    .json()
    .catch(() => undefined)
  if (answer !== undefined) return answer
  throw new FailedAnswer(`AirDesign's answer was unreadable: ${String(response.status)}`, response.status)
}

export function httpDoomRemote(): DoomRemote {
  const limited = answerLimits()
  const ask = (path: string, body: unknown, wait: "quick" | "patient", signal?: AbortSignal) => {
    const text = JSON.stringify(body)
    return limited({ path, bytes: doom.bytesOf(text), wait }, signal, (until, heard) => send(path, text, until, heard))
  }
  return {
    create: async (body) => doomRoutes.create.result(await ask(doomRoutes.create.path, body, "patient")),
    open: async (body) => doomRoutes.open.result(await ask(doomRoutes.open.path, body, "patient")),
    edit: async (body) => doomRoutes.edit.result(await ask(doomRoutes.edit.path, body, "quick")),
    since: async (body, signal) =>
      doomRoutes.since.result(await ask(doomRoutes.since.path, body, body.wait === true ? "patient" : "quick", signal)),
    screenshots: async (body) => doomRoutes.screenshots.result(await ask(doomRoutes.screenshots.path, body, "patient")),
    run: async (body) => doomRoutes.run.result(await ask(doomRoutes.run.path, body, "patient")),
    runs: async (body) => doomRoutes.runs.result(await ask(doomRoutes.runs.path, body, "patient")),
  }
}

type Stored = {
  fold: doom.Doom
  log: doom.Landed[]
  replaced: Map<doom.Rev, readonly doom.Replaced[]>
  waiting: (() => void)[]
}

const wire = (raw: unknown): unknown => JSON.parse(JSON.stringify(raw))

export function memoryDoomRemote(
  start: doom.Edit,
  landFirst: (fold: doom.Doom, first: doom.Landed) => doom.Doom | doom.Refusal = doom.applyEdit,
): DoomRemote {
  const decks = new Map<string, Stored>()
  const refusal = (name: "deck" | "cursor" | "payload") => ({ ok: false, refusal: name }) as const

  function opened(id: DeckId, fold: doom.Doom): DoomOpened {
    return { ok: true, deck: id, rev: fold.rev, fold, role: "owner" }
  }

  function shipped(fold: doom.Doom, held: readonly string[] | undefined): doom.Doom {
    if (held === undefined) return fold
    const named = new Set(held)
    const kept = (node: string): boolean => {
      const value = fold.nodes.get(node as doom.NodeId)
      const parent = value === undefined ? undefined : doom.parentOf(value)
      if (parent === null) return named.has(node)
      return parent === undefined || kept(parent.id)
    }
    const nodes = [...fold.nodes].filter(([node]) => kept(node))
    const revs = [...fold.revs].filter(([node]) => kept(node))
    return { ...fold, nodes: new Map(nodes), revs: new Map(revs) }
  }

  function asked(fold: doom.Doom, { onces, after, held }: Parameters<DoomRemote["open"]>[0]): doom.Doom {
    if (onces === undefined && after === undefined) return shipped(fold, held)
    const named = new Set(onces)
    const kept = [...fold.onces].filter(([once, rev]) => named.has(once) || (after !== undefined && rev > after))
    return { ...shipped(fold, held), onces: new Map(kept) }
  }

  function wake(stored: Stored) {
    for (const waiter of stored.waiting.splice(0)) waiter()
  }

  function caught(id: DeckId, stored: Stored, rev: number): DoomCaught {
    return {
      ok: true,
      deck: id,
      rev: stored.fold.rev,
      role: "owner",
      edits: stored.log.filter((landed) => landed.rev > rev).map(wire),
    }
  }

  return {
    async create(body) {
      const id = readDeckId(body.deck)
      if (!id.ok) return refusal("deck")
      if (!decks.has(id.deck)) {
        const first = { ...(wire(start) as doom.Edit), rev: doom.rev(1) }
        const next = landFirst(doom.emptyDoom, first)
        if (doom.isRefusal(next)) return refusal("payload")
        decks.set(id.deck, { fold: next, log: [first], replaced: new Map(), waiting: [] })
      }
      return opened(id.deck, decks.get(id.deck)!.fold)
    },
    async open(body) {
      const id = readDeckId(body.deck)
      const stored = id.ok ? decks.get(id.deck) : undefined
      return id.ok && stored !== undefined ? opened(id.deck, asked(stored.fold, body)) : refusal("deck")
    },
    async edit(body) {
      const id = readDeckId(body.deck)
      const stored = id.ok ? decks.get(id.deck) : undefined
      if (!id.ok || stored === undefined) return refusal("deck")
      const accepted = stored.fold.onces.get(body.edit.once)
      if (accepted !== undefined) return { ok: true, deck: id.deck, rev: accepted }
      const read = doom.readEdit(wire(body.edit), stored.fold)
      if (doom.isRefusal(read)) return { ok: false, refusal: "edit", ...read }
      const landed = { ...doom.completedEdit(stored.fold, read), rev: doom.rev(stored.fold.rev + 1) }
      const landing = doom.landEdit(stored.fold, landed, {
        accepting: true,
        counts: () => doom.countsOf(stored.fold),
        deck: () => doom.hasDeck(stored.fold),
      })
      if (doom.isRefusal(landing)) return { ok: false, refusal: "edit", ...landing }
      const next = landing.doom
      if (next === stored.fold) return { ok: true, deck: id.deck, rev: next.rev }
      if ((read.author.kind === "agent" && read.author.run !== undefined) || read.runUndo !== undefined)
        stored.replaced.set(landed.rev, doom.replacedBy(stored.fold, landed))
      stored.fold = next
      stored.log.push(landed)
      wake(stored)
      return { ok: true, deck: id.deck, rev: landed.rev }
    },
    async run(body) {
      const id = readDeckId(body.deck)
      const stored = id.ok ? decks.get(id.deck) : undefined
      if (!id.ok || stored === undefined) return refusal("deck")
      const turns = stored.log.filter((landed) => landed.runUndo?.run === body.run)
      const from = turns.findLast((landed) => landed.runUndo?.undone === false)?.rev ?? 0
      const edits = stored.log.filter(
        (landed) =>
          (landed.author.run === body.run || landed.runUndo?.run === body.run) &&
          landed.runUndo?.undone !== true &&
          landed.rev >= from,
      )
      const last = turns.at(-1)
      const bases = new Set(
        last?.writes.flatMap(({ blockUndo, base }) => (blockUndo === "discard" && base !== undefined ? [base] : [])),
      )
      const undone =
        last?.runUndo?.undone === true
          ? {
              edit: wire(last),
              replaced: wire(stored.replaced.get(last.rev) ?? []) as unknown[],
              inserts: stored.log.filter((landed) => bases.has(landed.rev)).map(wire),
              expired: false,
            }
          : undefined
      return {
        ok: true,
        deck: id.deck,
        rev: stored.fold.rev,
        edits: edits.map(wire),
        replaced: edits.map((landed) => wire(stored.replaced.get(landed.rev) ?? [])),
        ...(undone === undefined ? {} : { undone }),
      }
    },
    async since(body, signal) {
      const id = readDeckId(body.deck)
      const stored = id.ok ? decks.get(id.deck) : undefined
      if (!id.ok || stored === undefined) return refusal("deck")
      if (body.rev > stored.fold.rev) return refusal("cursor")
      while (body.wait === true && stored.fold.rev === body.rev && signal?.aborted !== true) {
        await new Promise<void>((resolve) => {
          stored.waiting.push(resolve)
          signal?.addEventListener("abort", () => resolve(), { once: true })
        })
      }
      signal?.throwIfAborted()
      return caught(id.deck, stored, body.rev)
    },
  }
}
