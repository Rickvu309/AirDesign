import { createHash } from "node:crypto"

import type { DeckHost, NamedImage, SlideShot, UndoHost } from "@airdesign/agent"
import {
  brandImage,
  type DeckId,
  type DoomRefusal,
  type person,
  readDeckId,
  readStoredPicture,
  screenshotWidths,
  type StoredPicture,
  type TemplateSummary,
} from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { servedFontMetrics } from "../platform/font-metrics.js"
import type { FontSource } from "../platform/font-source.js"
import { dataImageBytes } from "../platform/data-image.js"
import { fetchImage, readImage, type FetchWatch } from "../platform/image-fetch.js"
import { imageAddress } from "../platform/web-address.js"
import { pictureHosts } from "./picture-hosts.js"
import { inkColor } from "../platform/picture-ink.js"
import type { PinnedNet } from "../platform/pinned-net.js"
import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import type { DeckCache } from "./deck-cache.js"
import { type DeckScreenshots, shelfOf } from "./deck-screenshots.js"
import {
  createDoom,
  editDoom,
  landedAt,
  lastAgentRead,
  listDoom,
  openDoom,
  personRevs,
  rememberAgentRead,
  runDoom,
  runPositions,
} from "./doom-deck.js"
import { runUndoRevs, withDoomWrite } from "./doom-write.js"
import { accountLimitsOf, type AccountLimits } from "../platform/account-limits.js"
import { roomForCopies, roomForDeck } from "./account-room.js"
import { findLogos, type LogoFinder } from "./brand-logo.js"
import { imageUploadLink } from "./image-upload.js"
import { dropMedia, heldBytes, keepMedia, keepModel, mediaView, storedMedia, storedPixelSize } from "./media.js"
import { deckMedia } from "./deck-media.js"
import { busy, type Crop, drawSvg } from "../platform/svg-draw.js"
import type { RedactTemplate } from "./redact-template.js"
import { findTemplates, getTemplate, useTemplate } from "./templates.js"
import { agentSharing } from "./agent-sharing.js"
import { byAgent } from "./edit-by.js"
import type { AgentKey } from "../oauth/agent-key.js"
import type { PeopleOf, Tell } from "./deck-share.js"
import { crossing, noteRead, noteTemplates, reachOf, type Reach } from "./agent-reach.js"
import { shownLogoAddress } from "../platform/logo-dev.js"
import { searchesOnce, type PhotoSearch } from "../platform/pexels.js"

const measureBudget = 2_500

const tabHeadStart = 3_000
const tabAnswer = 15_000

const traceSides = { least: 16, most: 1_600 } as const

const cropShaped = (crop: Crop) =>
  [crop.x, crop.y, crop.w, crop.h].every(Number.isSafeInteger) && crop.x >= 0 && crop.y >= 0 && crop.w > 0 && crop.h > 0

const refusal = (kind: Exclude<DoomRefusal["refusal"], "edit">): DoomRefusal => ({ ok: false, refusal: kind })

type Answered = Awaited<ReturnType<typeof openDoom>> | Awaited<ReturnType<typeof editDoom>>

function decoded(answer: Answered): DoomRefusal | undefined {
  if (answer.ok) return undefined
  if (answer.refusal === "edit") {
    const { ok: _ok, refusal: _refusal, ...refused } = answer
    return { ok: false, refusal: "edit", ...refused }
  }
  return { ok: false, refusal: answer.refusal }
}

function opened(deck: DeckId, answer: Awaited<ReturnType<typeof openDoom>>) {
  const unread = decoded(answer)
  if (unread !== undefined || !answer.ok) return unread ?? refusal("payload")
  const fold = doom.readFold(answer.fold)
  return fold === undefined ? refusal("payload") : ({ ok: true, deck, rev: answer.rev, fold } as const)
}

type ImageStore = {
  readonly stores: number
  readonly originals: OriginalStore | undefined
  readonly net: PinnedNet | undefined
  readonly logos: LogoFinder | undefined
}

type Fetched = {
  readonly bytes: Uint8Array
  readonly width: number
  readonly height: number
  readonly alpha: boolean
  readonly type: string
  readonly brand?: { readonly name: string; readonly color?: doom.Hex }
}
const keptRefusal = (refusal: string) =>
  refusal === "limit" ? "full" : refusal === "busy" || refusal === "size" ? refusal : "store"

type Unfetched = { readonly refusal: Exclude<Extract<NamedImage, { readonly ok: false }>["refusal"], "ask"> }
type Unasked = { readonly ask: string }

type PictureRule = { readonly may: (url: URL) => boolean }

function personPictures(said: ReturnType<typeof person.said> | undefined): PictureRule {
  const hosts = new Set([...pictureHosts, ...(said?.hosts ?? [])])
  const allowed = new Set(said?.allowed ?? [])
  return { may: (url) => hosts.has(url.hostname) || allowed.has(`fetch:${url.href}`) }
}

async function fetchedImage(
  db: Sql,
  name: string,
  images: ImageStore,
  watch: FetchWatch,
  email: string,
): Promise<Fetched | Unfetched | Unasked> {
  const data = dataImageBytes(name)
  if (data !== null) return readImage(data, email)
  const brand = brandImage(name)
  if (brand === undefined) {
    const address = imageAddress(name)
    if (address === null) return { refusal: "address" }
    const fetched = await fetchImage(address, images.net, { lane: email }, watch)
    if (fetched.ok) return fetched
    return fetched.refusal === "ask" ? { ask: fetched.url } : { refusal: fetched.refusal }
  }
  const site = brand.deeper === true ? new URL(`https://${brand.domain}/`) : undefined
  if (site !== undefined && watch.may?.(site) === false) return { ask: site.href }
  const found = await findLogos(db, brand, watchedLogos(images.logos, watch.fetched))
  const [first] = found.ok ? found.logos : []
  if (first === undefined) return { refusal: found.ok ? "none" : found.miss === "limit" ? "lookups" : found.miss }
  const color = first.color ?? (await inkColor(first.bytes, email).catch(() => undefined))
  return { ...first, brand: { name: first.name, ...(color === undefined ? {} : { color }) } }
}

function watched(net: PinnedNet, fetched: (url: string) => void): PinnedNet {
  return {
    resolve: (host, signal) => net.resolve(host, signal),
    get: (url, at, signal, headers) => {
      fetched(shownLogoAddress(url))
      return net.get(url, at, signal, headers)
    },
  }
}

function watchedLogos(finder: LogoFinder | undefined, fetched: FetchWatch["fetched"]): LogoFinder | undefined {
  if (finder === undefined || fetched === undefined) return finder
  const { page, image, logoDev } = finder
  return {
    ...finder,
    ...(page === undefined ? {} : { page: watched(page, fetched) }),
    ...(image === undefined ? {} : { image: watched(image, fetched) }),
    ...(logoDev === undefined
      ? {}
      : { logoDev: { ...logoDev, net: watched(logoDev.net, fetched), image: watched(logoDev.image, fetched) } }),
  }
}

type Kept = (sha256: StoredPicture) => void

async function namedImage(
  db: Sql,
  deck: DeckId,
  email: string,
  name: string,
  images: ImageStore,
  kept: Kept,
  rule: PictureRule | undefined,
): Promise<NamedImage> {
  const held = readStoredPicture(name)
  if (held !== undefined) {
    if (images.originals === undefined) return { ok: false, refusal: "store" }
    const size = await storedPixelSize(db, deck, held, images.originals)
    return size === undefined ? { ok: false, refusal: "absent" } : { ok: true, asset: held, ...size }
  }
  const addresses: string[] = []
  const watch: FetchWatch = { ...(rule === undefined ? {} : { may: rule.may }), fetched: (url) => addresses.push(url) }
  const fetched = await fetchedImage(db, name, images, watch, email)
  const named = addresses.length === 0 ? {} : { fetched: addresses }
  if ("ask" in fetched)
    return { ok: false, refusal: "ask", ask: { kind: "fetch", address: fetched.ask, allow: `fetch:${fetched.ask}` } }
  if ("refusal" in fetched) return { ok: false, refusal: fetched.refusal, ...named }
  const stored = await keepMedia(db, deck, fetched.bytes, email, images.originals, images.stores)
  if (!stored.ok) return { ok: false, refusal: keptRefusal(stored.refusal), ...named }
  if (stored.fresh) kept(stored.sha256)
  const { width, height, alpha, brand } = fetched
  const vector = fetched.type === "image/svg+xml"
  return {
    ok: true,
    asset: stored.sha256,
    width,
    height,
    alpha,
    ...(vector ? { vector } : {}),
    ...(brand === undefined ? {} : { brand }),
    ...named,
  }
}

async function storedImages(
  db: Sql,
  deck: DeckId,
  email: string,
  names: readonly string[],
  images: ImageStore,
  kept: Kept,
  rule: PictureRule | undefined,
): Promise<ReadonlyMap<string, NamedImage>> {
  const found = new Map<string, NamedImage>()
  for (const name of names) {
    try {
      found.set(name, await namedImage(db, deck, email, name, images, kept, rule))
    } catch {
      found.set(name, { ok: false, refusal: "store" })
    }
  }
  return found
}

const slideKey = (fold: doom.Doom, slide: doom.NodeId) =>
  createHash("sha256").update(doom.slideKeyText(fold, slide)).digest("hex")

type AgentHostDeps = {
  readonly deck: Sql
  readonly email: string
  readonly people: PeopleOf
  readonly tell: Tell
  readonly mint: () => string
  readonly redact: RedactTemplate
  readonly origin: string
  readonly fonts: FontSource
  readonly originals?: OriginalStore
  readonly imageNet?: PinnedNet
  readonly logos?: LogoFinder
  readonly photos?: PhotoSearch | undefined
  readonly screenshots?: DeckScreenshots
  readonly screenshotWait?: number | undefined
  readonly decks?: DeckCache
  readonly deckCreated?: () => void
  readonly accountLimits?: AccountLimits | undefined
  readonly agent: AgentKey
  readonly reach?: {
    readonly aira: boolean
    readonly connected?: number | undefined
    readonly said: () => ReturnType<typeof person.said> | undefined
  }
}

export function agentHost(deps: AgentHostDeps): Omit<DeckHost, "admit" | "sendFeedback"> {
  const { deck: db, email, fonts } = deps
  const editor = byAgent(email, deps.agent)
  const limits = accountLimitsOf(deps)
  const images: ImageStore = { stores: limits.stored, originals: deps.originals, net: deps.imageNet, logos: deps.logos }
  const shots = deps.screenshots
  const wait = deps.screenshotWait ?? tabHeadStart
  const kept = new Map<DeckId, Set<StoredPicture>>()
  const fetching = new Set<Promise<unknown>>()
  const freshOf = (deck: DeckId) => kept.get(deck) ?? kept.set(deck, new Set()).get(deck)!
  const guarded =
    <Args extends unknown[], Result>(run: (...args: Args) => Promise<Result>) =>
    async (...args: Args): Promise<Result | DoomRefusal> => {
      try {
        return await run(...args)
      } catch {
        return refusal("server")
      }
    }
  const on = (client: Sql, decks?: DeckCache): UndoHost => ({
    measure: (folds, layers, extraTexts, scope) =>
      servedFontMetrics(fonts).measure(folds, measureBudget, layers, extraTexts, scope),
    open: guarded(async (deck) =>
      decks === undefined
        ? opened(deck, await openDoom(client, { deck, onces: [] }, email))
        : decks.open(client, deck, email),
    ),
    edit: guarded(async (deck, edit) => {
      const landed = await editDoom(
        client,
        { deck, edit: edit as unknown as Readonly<Record<string, unknown>> },
        editor,
        undefined,
        limits.stored,
      )
      return decoded(landed) ?? (landed.ok ? ({ ok: true, deck, rev: landed.rev } as const) : refusal("server"))
    }),
    run: guarded(async (deck, run) => {
      const found = await runDoom(client, { deck, run }, email)
      if (!found.ok) return found
      const log = { ok: true, edits: found.edits, replaced: found.replaced } as const
      return "undone" in found && found.undone !== undefined ? { ...log, undone: found.undone } : log
    }),
    positionsAt: async (deck, rev, nodes) => {
      try {
        return await runPositions(client, { deck, rev, nodes }, email)
      } catch {
        return undefined
      }
    },
    undoRevs: (deck, agent) => runUndoRevs(client, deck, email, agent),
  })
  const deckFor = (once: string) =>
    readDeckId(createHash("sha256").update(`${email}\n${once}`).digest("hex").slice(0, 32))
  const missing = { ok: false, refusal: "missing" } as const
  const reachNow = (): Reach | undefined =>
    deps.reach === undefined
      ? undefined
      : reachOf(
          {
            aira: deps.reach.aira,
            agent: deps.agent,
            email,
            ...(deps.reach.connected === undefined ? {} : { connected: deps.reach.connected }),
          },
          deps.reach.said(),
        )
  const madeHere = async (answer: ReturnType<typeof opened>) => {
    const reach = reachNow()
    if (answer.ok && reach !== undefined) await noteRead(db, reach, [answer.deck], true, true)
    return answer
  }
  const readTemplates = async () => {
    const reach = reachNow()
    if (reach !== undefined) await noteTemplates(db, reach)
  }
  return {
    account: email,
    noteRead: async (decks, whole) => {
      const reach = reachNow()
      if (reach !== undefined) await noteRead(db, reach, decks, whole)
    },
    crossing: async (deck, edit) => {
      const reach = reachNow()
      return reach === undefined ? {} : crossing(db, reach, deck, edit)
    },
    sharing: async (ask) => {
      try {
        return await agentSharing(ask, {
          db,
          email,
          people: deps.people,
          tell: deps.tell,
          originals: deps.originals,
          mint: deps.mint,
          redact: deps.redact,
          origin: deps.origin,
          room: (bytes) => roomForDeck(db, email, limits, bytes),
          stores: limits.stored,
          copies: (bytes) => roomForCopies(db, email, limits, bytes),
        })
      } catch {
        return { ok: false, refusal: "server" }
      }
    },
    templates: guarded(async (asked) => {
      const found = await findTemplates(db, asked, email)
      await readTemplates()
      return { ok: true, templates: found.templates as readonly TemplateSummary[] }
    }),
    template: guarded(async (template) => {
      const found = await getTemplate(db, { template }, email)
      if (found.ok) await readTemplates()
      return found.ok ? { ok: true, template: found.template as TemplateSummary } : missing
    }),
    createFromTemplate: guarded(async (template, name, once) => {
      const id = deckFor(once)
      if (!id.ok) return refusal("deck")
      const used = await useTemplate(
        db,
        { template, name },
        email,
        deps.originals,
        () => id.deck,
        (bytes) => roomForDeck(db, email, limits, bytes),
      )
      if (!used.ok && used.refusal === "missing") {
        const readable = await getTemplate(db, { template }, email)
        return readable.ok && readable.template.publishedRev !== null
          ? ({ ok: false, refusal: "images" } as const)
          : missing
      }
      if (!used.ok && used.refusal !== "present") return refusal(used.refusal === "storage" ? "server" : "payload")
      if (used.ok) deps.deckCreated?.()
      return madeHere(opened(id.deck, await openDoom(db, { deck: id.deck, onces: [] }, email)))
    }),
    landedAt: (deck, once) => landedAt(db, deck, once),
    agentReads: {
      last: (deck, agent) => lastAgentRead(db, deck, agent),
      remember: (deck, agent, rev) => rememberAgentRead(db, deck, agent, rev),
      byPerson: (deck, revs) => personRevs(db, deck, revs),
    },
    list: guarded(async (cursor, limit) => listDoom(db, email, cursor, limit)),
    create: guarded(async (name, theme, format, once) => {
      const id = deckFor(once)
      if (!id.ok) return refusal("deck")
      return madeHere(
        opened(
          id.deck,
          await createDoom(
            db,
            { deck: id.deck, onces: [] },
            email,
            {
              ...(name === undefined ? {} : { name }),
              ...(theme === undefined ? {} : { theme }),
              ...(format === undefined ? {} : { format }),
            },
            deps.deckCreated,
            () => roomForDeck(db, email, limits),
          ),
        ),
      )
    }),
    images: async (deck, names) => {
      const rule = deps.reach?.aira === true ? personPictures(deps.reach.said()) : undefined
      const found = storedImages(db, deck, email, names, images, (sha256) => freshOf(deck).add(sha256), rule)
      fetching.add(found)
      try {
        return await found
      } finally {
        fetching.delete(found)
      }
    },
    models: {
      keep: async (deck, bytes) => {
        try {
          const stored = await keepModel(db, deck, bytes, email, deps.originals, limits.stored)
          if (!stored.ok) return undefined
          if (stored.fresh) freshOf(deck).add(stored.sha256)
          return stored.sha256
        } catch {
          return undefined
        }
      },
      read: (deck, sha256s) => heldBytes(db, deck, sha256s, deps.originals).catch(() => new Map()),
    },
    traceImage: async (deck, asset, size, crop) => {
      if (!Number.isInteger(size) || size < traceSides.least || size > traceSides.most) return undefined
      if (crop !== undefined && !cropShaped(crop)) return undefined
      try {
        const bytes = await mediaView(db, { deck, sha256: asset }, email, deps.originals, limits.stored)
        if (bytes === undefined || bytes === busy) return bytes
        const ask = { bytes, density: 72, width: size, height: size, fit: "inside" } as const
        return await drawSvg(email, crop === undefined ? ask : { ...ask, crop })
      } catch {
        return undefined
      }
    },
    ...(deps.photos === undefined ? {} : { photos: searchesOnce(deps.photos) }),
    uploadLink: async (deck) => {
      try {
        return await imageUploadLink(db, deck, email, deps.origin)
      } catch {
        return { ok: false, refusal: "server" }
      }
    },
    releaseImages: async (deck) => {
      await Promise.allSettled([...fetching])
      const fresh = [...(kept.get(deck) ?? [])]
      kept.delete(deck)
      if (fresh.length === 0) return
      const answer = await openDoom(db, { deck, onces: [] }, email)
      const fold = answer.ok ? doom.readFold(answer.fold) : undefined
      if (fold === undefined) return
      const used = deckMedia(fold)
      await dropMedia(
        db,
        deck,
        fresh.filter((sha256) => !used.has(sha256)),
        email,
      )
    },
    ...(shots === undefined
      ? {}
      : {
          openTab: () => shots.openTab(email),
          screenshots: async (deck, fold, slides, width) => {
            const keys = slides.map((slide) => ({ slide, key: slideKey(fold, slide) }))
            const usual = Math.min(screenshotWidths.usual, doom.deckOf(fold).size.w)
            const pixels = width ?? usual
            const taken =
              pixels === usual ? await shots.take(shelfOf(deck, email), keys, wait, tabAnswer) : "no painter"
            const tab = taken === "no painter" ? new Map<doom.NodeId, SlideShot>() : taken
            const unsent = keys.filter(({ slide }) => !tab.has(slide))
            if (unsent.length === 0) return tab
            const asset = async (sha256: StoredPicture) => {
              const view = await storedMedia(db, deck, sha256, deps.originals, limits.stored)
              return view === "busy" ? undefined : view
            }
            const sources = { fonts, asset }
            const painted = await Promise.all(
              unsent.map(({ slide, key }) =>
                shots.pictures.paint({
                  account: email,
                  key: `${deck}:${key}:${String(pixels)}`,
                  fold,
                  slide,
                  width: pixels,
                  sources,
                }),
              ),
            )
            const server = new Map(unsent.map(({ slide }, at) => [slide, painted[at]!]))
            return new Map(keys.map(({ slide }) => [slide, tab.get(slide) ?? server.get(slide)!]))
          },
        }),
    ...on(db, deps.decks),
    withUndo: (deck, undo) => guarded(() => withDoomWrite(db, deck, email, (client) => undo(on(client))))(),
  }
}
