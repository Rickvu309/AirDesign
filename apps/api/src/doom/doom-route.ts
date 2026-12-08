import type { IncomingMessage, ServerResponse } from "node:http"

import {
  clientFormat,
  deckRoutes,
  doomRoutes,
  formatHeader,
  olderClient,
  stampFormat,
  viewMedia,
  type TabSelection,
} from "@airdesign/catalog"

import type { DeckScreenshots } from "./deck-screenshots.js"
import type { JsonHttp, PostRoute } from "../platform/json-route.js"
import type { DeckListen } from "../platform/listen.js"
import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { createDoom, editDoom, openDoom, runDoom, doomRev, sinceDoom } from "./doom-deck.js"
import { canEditDeck } from "./deck-access.js"
import { deleteDecks, listDecks, restoreDeck, starDeck, trashDeck } from "./deck-list.js"
import { downloadMedia, mediaBytes, uploadMedia } from "./media.js"
import type { Track } from "../signals/signals.js"

type DoomVisit = {
  readonly options: {
    readonly deck: Sql
    readonly listen: DeckListen
    readonly screenshots: DeckScreenshots
    readonly track: Track
    readonly originals?: OriginalStore | undefined
  }
  readonly req: IncomingMessage
  readonly res: ServerResponse
}

type Surface = "app" | "chat" | "present" | "guest"

export function countClient(track: Track, email: string | undefined, raw: unknown, surface: Surface): void {
  const format = clientFormat(raw)
  if (olderClient(format)) track(email, { event: "deck_client", properties: { format: String(format), surface } })
}

function fromChat(options: DoomOptions, email: string, raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw
  const { format, ...body } = raw as Record<string, unknown>
  countClient(options.track, email, format, "chat")
  return body
}

type DoomHttp<Visit> = JsonHttp<Visit> & { readonly gone: (res: ServerResponse) => AbortSignal }

type Painting = { readonly deck: string; readonly screenshots?: boolean | undefined; readonly paints: boolean }

const owed = (options: DoomVisit["options"], parsed: Painting) =>
  parsed.paints && parsed.screenshots !== true && options.screenshots.wanted(parsed.deck as never)

function withScreenshots<Caught extends object>(options: DoomVisit["options"], parsed: Painting, caught: Caught) {
  return owed(options, parsed) ? { ...caught, screenshots: true as const } : caught
}

async function heldSince(
  options: DoomVisit["options"],
  parsed: {
    readonly deck: Parameters<typeof sinceDoom>[1]["deck"]
    readonly rev: number
    readonly screenshots?: boolean | undefined
    readonly selection?: TabSelection | undefined
    readonly role?: string | undefined
    readonly paints: boolean
  },
  email: string,
  signal: AbortSignal,
) {
  let first: string | undefined | null = parsed.role ?? null
  for (;;) {
    const answered = new AbortController()
    const hold = AbortSignal.any([signal, answered.signal])
    const woken = options.listen.wait(hold, { deck: parsed.deck }).then(() => false)
    const jobs = parsed.paints ? options.screenshots.lease(parsed.deck, hold) : woken
    try {
      await options.listen.ready()
      if (signal.aborted) return undefined
      const caught = await sinceDoom(options.deck, parsed, email)
      if (!caught.ok) return caught
      first = first === null ? caught.role : first
      if (caught.edits.length > 0 || caught.role !== first || owed(options, parsed))
        return withScreenshots(options, parsed, caught)
      options.screenshots.watchTab(email, { deck: parsed.deck, selection: parsed.selection }, hold)
      const wanted = await Promise.race([woken, jobs])
      if (signal.aborted) return undefined
      if (wanted) return { ...caught, screenshots: true as const }
    } finally {
      answered.abort()
    }
  }
}

type DoomOptions = DoomVisit["options"]
type Read<Parsed> = (raw: unknown) => Parsed
type Parsed<R extends Read<{ readonly ok: boolean }>> = Extract<ReturnType<R>, { readonly ok: true }>

type Since = Parsed<typeof doomRoutes.since.read> & { readonly paints: boolean }

async function painting(options: DoomOptions, parsed: Parsed<typeof doomRoutes.since.read>, email: string) {
  return { ...parsed, paints: await canEditDeck(options.deck, email, parsed.deck) }
}

async function unheldSince(options: DoomOptions, parsed: Since, email: string) {
  const caught = await sinceDoom(options.deck, parsed, email)
  return caught.ok ? withScreenshots(options, parsed, caught) : caught
}

async function keptScreenshots(
  options: DoomOptions,
  parsed: Parsed<typeof doomRoutes.screenshots.read>,
  email: string,
) {
  const known = await doomRev(options.deck, parsed.deck, email)
  if (!known.ok) return known
  if (parsed.rev > known.rev) return { ok: false, refusal: "stale" }
  if (!(await canEditDeck(options.deck, email, parsed.deck))) return { ok: false, refusal: "owner" }
  const missing = options.screenshots.keep(parsed.deck, parsed.rev, parsed.screenshots)
  return { ok: true, deck: parsed.deck, missing: options.screenshots.wantedAmong(parsed.deck, missing) }
}

export const viewHold = 25_000

async function answerRead<R extends Read<{ readonly ok: boolean }>>(
  read: R,
  raw: unknown,
  answer: (parsed: Parsed<R>) => Promise<unknown>,
): Promise<unknown> {
  const parsed = read(raw)
  return parsed.ok ? stamped(await answer(parsed as Parsed<R>)) : parsed
}

function stamped(answer: unknown): unknown {
  return typeof answer === "object" && answer !== null ? stampFormat(answer) : answer
}

export function doomViewHost(options: DoomOptions, email: string, hold = viewHold) {
  return {
    open: (raw: unknown) =>
      answerRead(doomRoutes.open.read, fromChat(options, email, raw), (parsed) => {
        options.screenshots.sawView(email)
        return openDoom(options.deck, parsed, email)
      }),
    since: (raw: unknown, signal: AbortSignal) =>
      answerRead(doomRoutes.since.read, fromChat(options, email, raw), async (read) => {
        options.screenshots.sawView(email)
        const parsed = await painting(options, read, email)
        const held =
          parsed.wait === true
            ? await heldSince(options, parsed, email, AbortSignal.any([signal, AbortSignal.timeout(hold)]))
            : undefined
        return held ?? unheldSince(options, parsed, email)
      }),
    screenshots: (raw: unknown) =>
      answerRead(doomRoutes.screenshots.read, fromChat(options, email, raw), (parsed) =>
        keptScreenshots(options, parsed, email),
      ),
    media: (raw: unknown) =>
      answerRead(viewMedia.read, raw, (parsed) => mediaBytes(options.deck, parsed, email, options.originals)),
  }
}

export function doomRouteList<Visit extends DoomVisit>(http: DoomHttp<Visit>): readonly PostRoute<Visit>[] {
  const route = http.jsonRoute
  const deckRoute: typeof route = (served, answer) =>
    route(served, async (visit, parsed, email) => {
      countClient(visit.options.track, email, visit.req.headers[formatHeader], "app")
      return stamped(await answer(visit, parsed, email))
    })
  return [
    route(deckRoutes.list, (visit, _parsed, email) => listDecks(visit.options.deck, email)),
    route(deckRoutes.star, (visit, parsed, email) => starDeck(visit.options.deck, parsed, email)),
    route(deckRoutes.trash, (visit, parsed, email) => trashDeck(visit.options.deck, parsed, email)),
    route(deckRoutes.restore, (visit, parsed, email) => restoreDeck(visit.options.deck, parsed, email)),
    route(deckRoutes.delete, (visit, parsed, email) => deleteDecks(visit.options.deck, parsed, email)),
    route(deckRoutes.mediaUpload, (visit, parsed, email) =>
      uploadMedia(visit.options.deck, parsed, email, visit.options.originals),
    ),
    route(deckRoutes.media, (visit, parsed, email) =>
      downloadMedia(visit.options.deck, parsed, email, visit.options.originals),
    ),
    deckRoute(doomRoutes.create, (visit, parsed, email) =>
      createDoom(visit.options.deck, parsed, email, {}, () =>
        visit.options.track(email, { event: "deck_created", properties: { source: parsed.source ?? "web" } }),
      ),
    ),
    deckRoute(doomRoutes.open, (visit, parsed, email) => openDoom(visit.options.deck, parsed, email)),
    deckRoute(doomRoutes.edit, (visit, parsed, email) => editDoom(visit.options.deck, parsed, email)),
    deckRoute(doomRoutes.screenshots, (visit, parsed, email) => keptScreenshots(visit.options, parsed, email)),
    deckRoute(doomRoutes.run, (visit, parsed, email) => runDoom(visit.options.deck, parsed, email)),
    deckRoute(doomRoutes.since, async (visit, read, email) => {
      const parsed = await painting(visit.options, read, email)
      if (parsed.wait !== true) return unheldSince(visit.options, parsed, email)
      const signal = http.gone(visit.res)
      const caught = await heldSince(visit.options, parsed, email, signal)
      return signal.aborted || visit.res.writableEnded || visit.res.destroyed ? undefined : caught
    }),
  ]
}
