import { createHash } from "node:crypto"

import type { DeckHost, SlideShot } from "@airdesign/agent"
import { screenshotWidths, sheetBytes, type StoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { PictureSources } from "../picture/server-pictures.js"
import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { type DeckScreenshots, shelfOf } from "./deck-screenshots.js"
import { storedMedia } from "./media.js"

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
    const whole = pixels === usual && view === undefined
    const taken = whole ? await shots.take(shelfOf(deck, email), keys, wait, tabAnswer) : "no painter"
    const tab = taken === "no painter" ? new Map<doom.NodeId, SlideShot>() : taken
    const unsent = keys.filter(({ slide }) => !tab.has(slide))
    if (unsent.length === 0) return tab
    const asset = async (sha256: StoredPicture) => {
      const view = await storedMedia(db, deck, sha256, originals, stores)
      return view === "busy" ? undefined : view
    }
    const sources = { fonts, asset }
    const server = new Map<doom.NodeId, SlideShot>()
    for (const { slide, key } of unsent)
      server.set(
        slide,
        await shots.pictures.paint({
          account: email,
          key: [deck, key, pixels, ...(view === undefined ? [] : [JSON.stringify(view)])].join(":"),
          fold,
          slide,
          width: pixels,
          ...(view === undefined ? {} : { view }),
          sources,
        }),
      )
    return new Map(keys.map(({ slide }) => [slide, tab.get(slide) ?? server.get(slide)!]))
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
