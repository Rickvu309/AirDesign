import { createHash } from "node:crypto"
import { setTimeout as pause } from "node:timers/promises"

import type { DeckHost, SlideShot } from "@airdesign/agent"
import { screenshotWidths, sheetBytes, type StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { PictureSources } from "../picture/server-pictures.js"
import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { type DeckScreenshots, type ScreenshotKey, shelfOf } from "./deck-screenshots.js"
import { storedMedia } from "./media.js"
import { painterFor } from "./slide-painter.js"

const serverHeadStart = 300
const tabHeadStart = 3_000
const tabAnswer = 15_000

const slideKey = (fold: doom.Doom, slide: doom.NodeId) =>
  createHash("sha256").update(doom.slideKeyText(fold, slide)).digest("hex")

type Painting = {
  readonly db: Sql
  readonly email: string
  readonly shots: DeckScreenshots
  readonly wait: number | undefined
  readonly fonts: PictureSources["fonts"]
  readonly originals: OriginalStore | undefined
  readonly stores: number
}

export function deckPainter({
  db,
  email,
  shots,
  wait = tabHeadStart,
  fonts,
  originals,
  stores,
}: Painting): NonNullable<DeckHost["screenshots"]> {
  return async (deck, fold, slides, width, view) => {
    const keys = slides.map((slide) => ({ slide, key: slideKey(fold, slide) }))
    const usual = Math.min(screenshotWidths.usual, doom.deckOf(fold).size.w)
    const pixels = width ?? usual
    const asset = async (sha256: StoredPicture) => {
      const view = await storedMedia(db, deck, sha256, originals, stores)
      return view === "busy" ? undefined : view
    }
    const sources = { fonts, asset }
    const onServer = ({ slide, key }: ScreenshotKey, over?: AbortSignal) =>
      shots.pictures.paint({
        account: email,
        key: [deck, key, pixels, ...(view === undefined ? [] : [JSON.stringify(view)])].join(":"),
        fold,
        slide,
        width: pixels,
        ...(view === undefined ? {} : { view }),
        sources,
        over,
      })
    const taken = new Map<doom.NodeId, SlideShot>()
    if (pixels !== usual || view !== undefined) {
      for (const each of keys) taken.set(each.slide, await onServer(each))
      return taken
    }
    const shelf = shelfOf(deck, email)
    const answered = new AbortController()
    let asking: ReturnType<typeof shots.take> | undefined
    const askTab = (left: readonly ScreenshotKey[], each: ScreenshotKey) => {
      asking ??= shots.take(shelf, left, wait, tabAnswer, answered.signal).finally(() => answered.abort())
      return shots.landed(shelf, each, answered.signal)
    }
    const paint = async (each: ScreenshotKey, left: readonly ScreenshotKey[], over: AbortSignal) => {
      const sent = shots.fresh(shelf, each.slide, each.key)
      if (sent !== undefined) return sent
      const painter = painterFor(fold, each.slide)
      if (painter === "tab" || (painter === "both" && shots.pictures.painting() > 0))
        return (await askTab(left, each)) ?? (await onServer(each))
      const painting = onServer(each, over)
      if (asking === undefined && painter === "server") {
        const alone = await Promise.race([painting, pause(serverHeadStart)])
        if (typeof alone === "string") return alone
      }
      const tab = askTab(left, each)
      const first = await Promise.race([painting, tab])
      if (typeof first === "string") return first
      const [server, late] = await Promise.all([painting, tab])
      if (late !== undefined || typeof server === "string") return late ?? server
      const said = await asking
      return (said === undefined || said === "no painter" ? undefined : said.get(each.slide)) ?? server
    }
    try {
      for (const [at, each] of keys.entries()) {
        const over = new AbortController()
        taken.set(each.slide, await paint(each, keys.slice(at), over.signal))
        over.abort()
      }
      return taken
    } finally {
      answered.abort()
    }
  }
}

export function deckSheet(shots: DeckScreenshots, email: string): NonNullable<DeckHost["sheet"]> {
  return (size, tiles) =>
    shots.pictures.sheet({
      account: email,
      size,
      tiles: tiles.map(({ number, shot }) => (shot === undefined ? { number } : { number, data: shot })),
      bytes: sheetBytes,
    })
}
