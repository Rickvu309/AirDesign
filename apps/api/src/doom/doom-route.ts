import type { IncomingMessage, ServerResponse } from "node:http"

import {
  deckRoutes,
  doomRoutes,
  formatHeader,
  offeredProducts,
  readableProducts,
  stampFormat,
  viewMedia,
  type DeckId,
  type TabSelection,
  landInTurn,
} from "@airdesign/catalog"

import { type DeckScreenshots, shelfOf } from "./deck-screenshots.js"
import type { JsonHttp, PostRoute } from "../platform/json-route.js"
import type { Leaving } from "../platform/leaving.js"
import type { DeckListen } from "../platform/listen.js"
import type { OriginalStore } from "../platform/original-store.js"
import { accountLimitsOf, type AccountLimits, type FilmMakers, makesFilms } from "../platform/account-limits.js"
import type { Sql } from "../platform/pool.js"
import { roomForDeck } from "./account-room.js"
import { createDoom, editDoom, runDoom, runTimesDoom, doomRev, sinceDoom } from "./doom-deck.js"
import { readStart } from "./doom-start.js"
import { canEditDeck } from "./deck-access.js"
import { byPerson } from "./edit-by.js"
import { runReads } from "./agent-reach.js"
import { deleteDecks, listDecks, restoreDeck, starDeck, trashDeck } from "./deck-list.js"
import { bringFilmFiles, keepFilmFile, uploadFilmFile } from "./film-media.js"
import { downloadMedia, mediaBytes, uploadMedia } from "./media.js"
import type { Track } from "../signals/signals.js"
import type { CountClient } from "./older-clients.js"
import { StreamedJson } from "./streamed-json.js"
import { openedDoom, openedWhole } from "./streamed-open.js"

const filmsClosed = {
  ok: false,
  refusal: "field",
  field: "product",
  fault: "form",
  form: offeredProducts.join(", "),
} as const

type DoomVisit = {
  readonly options: {
    readonly deck: Sql
    readonly listen: DeckListen
    readonly leaving: Pick<Leaving, "hold">
    readonly screenshots: DeckScreenshots
    readonly track: Track
    readonly countClient: CountClient
    readonly originals?: OriginalStore | undefined
    readonly accountLimits?: AccountLimits
    readonly trimHistory?: boolean | undefined
    readonly editorHold?: number | undefined
    readonly films?: FilmMakers | undefined
  }
  readonly req: IncomingMessage
  readonly res: ServerResponse
}

function fromChat(options: DoomOptions, email: string, raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) return raw
  const { format, ...body } = raw as Record<string, unknown>
  options.countClient(email, format, "chat")
  return body
}

type DoomHttp<Visit> = JsonHttp<Visit> & { readonly gone: (res: ServerResponse) => AbortSignal }

type Painting = {
  readonly deck: DeckId
  readonly screenshots?: boolean | undefined
  readonly paints: boolean
}

const owed = (options: DoomVisit["options"], parsed: Painting, email: string) =>
  parsed.paints && parsed.screenshots !== true && options.screenshots.wanted(shelfOf(parsed.deck, email))

function withScreenshots<Caught extends object>(
  options: DoomVisit["options"],
  parsed: Painting,
  email: string,
  caught: Caught,
) {
  return owed(options, parsed, email) ? { ...caught, screenshots: true as const } : caught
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
  gone: AbortSignal = signal,
) {
  let first: string | undefined | null = parsed.role ?? null
  for (;;) {
    const answered = new AbortController()
    const hold = AbortSignal.any([signal, answered.signal])
    const woken = options.listen.wait(hold, { deck: parsed.deck }).then(() => false)
    const jobs = parsed.paints ? options.screenshots.lease(shelfOf(parsed.deck, email), hold, gone) : woken
    try {
      await options.listen.ready()
      if (signal.aborted) return undefined
      const caught = await sinceDoom(options.deck, parsed, email)
      if (!caught.ok) return caught
      first = first === null ? caught.role : first
      if (caught.edits.length > 0 || caught.role !== first || owed(options, parsed, email))
        return withScreenshots(options, parsed, email, caught)
      options.screenshots.watchTab(email, { deck: parsed.deck, selection: parsed.selection }, hold, gone)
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

function sinceNow(options: DoomOptions, parsed: Since, email: string) {
  const { deck, selection } = parsed
  if (selection !== undefined) options.screenshots.chooseTab(email, { deck, selection })
  return unheldSince(options, parsed, email)
}

async function unheldSince(options: DoomOptions, parsed: Since, email: string) {
  const caught = await sinceDoom(options.deck, parsed, email)
  return caught.ok ? withScreenshots(options, parsed, email, caught) : caught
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
  const shelf = shelfOf(parsed.deck, email)
  const missing = options.screenshots.keep(shelf, parsed.rev, parsed.screenshots)
  return { ok: true, deck: parsed.deck, missing: options.screenshots.wantedAmong(shelf, missing) }
}

const viewHold = 25_000

const editorHold = 75_000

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
      answerRead(doomRoutes.open.read, fromChat(options, email, raw), (parsed) =>
        openedWhole(options.deck, parsed, email),
      ),
    since: (raw: unknown, signal: AbortSignal) =>
      answerRead(doomRoutes.since.read, fromChat(options, email, raw), async (read) => {
        const parsed = await painting(options, read, email)
        if (parsed.wait !== true) return sinceNow(options, parsed, email)
        const held = await options.leaving.hold((left) =>
          heldSince(options, parsed, email, AbortSignal.any([signal, left, AbortSignal.timeout(hold)]), signal),
        )
        return held ?? unheldSince(options, parsed, email)
      }),
    screenshots: (raw: unknown) =>
      answerRead(doomRoutes.screenshots.read, fromChat(options, email, raw), (parsed) =>
        keptScreenshots(options, parsed, email),
      ),
    media: (raw: unknown) =>
      answerRead(viewMedia.read, raw, (parsed) =>
        mediaBytes(options.deck, parsed, email, options.originals, accountLimitsOf(options).stored),
      ),
  }
}

export function doomRouteList<Visit extends DoomVisit>(http: DoomHttp<Visit>): readonly PostRoute<Visit>[] {
  const route = http.jsonRoute
  const deckRoute: typeof route = (served, answer) =>
    route(served, async (visit, parsed, email) => {
      visit.options.countClient(email, visit.req.headers[formatHeader], "app")
      const answered = await answer(visit, parsed, email)
      return answered instanceof StreamedJson ? answered : stamped(answered)
    })
  return [
    route(deckRoutes.list, (visit, _parsed, email) =>
      listDecks(
        visit.options.deck,
        email,
        readableProducts(visit.req.headers[formatHeader]),
        makesFilms(visit.options.films, email),
      ),
    ),
    route(deckRoutes.star, (visit, parsed, email) => starDeck(visit.options.deck, parsed, email)),
    route(deckRoutes.trash, (visit, parsed, email) => trashDeck(visit.options.deck, parsed, email)),
    route(deckRoutes.restore, (visit, parsed, email) => restoreDeck(visit.options.deck, parsed, email)),
    route(deckRoutes.delete, (visit, parsed, email) => deleteDecks(visit.options.deck, parsed, email)),
    route(deckRoutes.mediaUpload, (visit, parsed, email) =>
      uploadMedia(visit.options.deck, parsed, email, visit.options.originals, accountLimitsOf(visit.options).stored),
    ),
    route(deckRoutes.media, (visit, parsed, email) =>
      downloadMedia(visit.options.deck, parsed, email, visit.options.originals),
    ),
    route(deckRoutes.filmUpload, (visit, parsed, email) =>
      uploadFilmFile(visit.options.deck, parsed, email, visit.options.originals, accountLimitsOf(visit.options).stored),
    ),
    route(deckRoutes.filmKeep, (visit, parsed, email) =>
      keepFilmFile(visit.options.deck, parsed, email, visit.options.originals, accountLimitsOf(visit.options).stored),
    ),
    route(deckRoutes.filmBring, (visit, parsed, email) =>
      bringFilmFiles(visit.options.deck, parsed, email, visit.options.originals, accountLimitsOf(visit.options).stored),
    ),
    deckRoute(doomRoutes.create, async (visit, parsed, email) => {
      if (parsed.product === "motion" && !makesFilms(visit.options.films, email)) return filmsClosed
      const read = readStart(parsed)
      if (!read.ok) return read
      return createDoom(
        visit.options.deck,
        parsed,
        email,
        read.start,
        () => visit.options.track(email, { event: "deck_created", properties: { source: parsed.source ?? "web" } }),
        () => roomForDeck(visit.options.deck, email, accountLimitsOf(visit.options)),
      )
    }),
    deckRoute(doomRoutes.open, (visit, parsed, email) => openedDoom(visit.options.deck, parsed, email)),
    deckRoute(doomRoutes.edit, (visit, parsed, email) =>
      landInTurn(parsed.edit, parsed.next ?? [], (edit) =>
        editDoom(
          visit.options.deck,
          { deck: parsed.deck, edit },
          byPerson(email),
          undefined,
          accountLimitsOf(visit.options).stored,
          visit.options.trimHistory,
        ),
      ),
    ),
    deckRoute(doomRoutes.screenshots, (visit, parsed, email) => keptScreenshots(visit.options, parsed, email)),
    deckRoute(doomRoutes.run, (visit, parsed, email) => runDoom(visit.options.deck, parsed, email)),
    deckRoute(doomRoutes.runs, async (visit, parsed, email) => {
      const timed = await runTimesDoom(visit.options.deck, parsed, email)
      return timed.ok ? { ...timed, reads: await runReads(visit.options.deck, parsed.deck, email, parsed.runs) } : timed
    }),
    deckRoute(doomRoutes.since, async (visit, read, email) => {
      const parsed = await painting(visit.options, read, email)
      if (parsed.wait !== true) return sinceNow(visit.options, parsed, email)
      const gone = http.gone(visit.res)
      const over = AbortSignal.timeout(visit.options.editorHold ?? editorHold)
      const caught = await visit.options.leaving.hold((left) =>
        heldSince(visit.options, parsed, email, AbortSignal.any([gone, left, over]), gone),
      )
      if (gone.aborted || visit.res.writableEnded || visit.res.destroyed) return undefined
      return caught ?? unheldSince(visit.options, parsed, email)
    }),
  ]
}
