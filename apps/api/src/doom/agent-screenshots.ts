import { createHash } from "node:crypto"

import type { DeckHost, SlideShot } from "@airdesign/agent"
import { type DeckId, screenshotBytes, screenshotWidths, sheetBytes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import type { PictureSources } from "../picture/server-pictures.js"
import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { type DeckScreenshots, type ScreenshotKey, shelfOf } from "./deck-screenshots.js"
import { storedMedia } from "./media.js"
import { pictureRooms } from "./picture-rooms.js"
import { serverDraws } from "./slide-painter.js"

const tabHeadStart = 3_000
const tabAnswer = 15_000
const filmHeadStart = 10_000
const filmAnswer = 40_000
const photoShotsNeedATab =
  "No picture of the shots of a photo: they come from an AirDesign tab with this film open, and none is open. Ask the person to open it."

const ofLayers = (fold: doom.Doom, slide: doom.NodeId) => doom.propOf(fold.nodes.get(slide), "timing") !== undefined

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

export const assetsOf =
  (
    { db, originals, stores }: Pick<Painting, "db" | "originals" | "stores">,
    deck: DeckId,
    rooms?: ReturnType<typeof pictureRooms>,
  ): PictureSources["asset"] =>
  async (sha256) => {
    const view = await storedMedia(db, deck, sha256, originals, stores, "full", undefined, rooms?.get(sha256))
    return view === "busy" ? undefined : view
  }

export function deckFilmer({ shots, email, fonts, ...media }: Omit<Painting, "wait">): NonNullable<DeckHost["filmed"]> {
  return (deck, fold, asked, beats) =>
    shots.pictures.film({
      account: email,
      key: JSON.stringify([deck, fold.rev, doom.deckOf(fold).size, asked, beats]),
      fold,
      shots: asked,
      ...(beats === undefined ? {} : { beats }),
      bytes: screenshotBytes,
      sources: { fonts, asset: assetsOf(media, deck) },
    })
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
    const rooms = pictureRooms(fold, slides, pixels / doom.deckOf(fold).size.w)
    const sources = { fonts, asset: assetsOf({ db, originals, stores }, deck, rooms) }
    const onServer = ({ slide, key }: ScreenshotKey, whole = false) =>
      shots.pictures.paint({
        account: email,
        key: [
          deck,
          key,
          pixels,
          ...(view === undefined ? [] : [JSON.stringify(view)]),
          ...(whole ? ["whole"] : []),
        ].join(":"),
        fold,
        slide,
        width: pixels,
        ...(view === undefined ? {} : { view }),
        ...(whole ? { whole } : {}),
        sources,
      })
    const shelf = shelfOf(deck, email)
    if (doom.deckProduct(fold) === "motion") {
      const lit = keys.filter(({ slide }) => !ofLayers(fold, slide))
      const layered = keys.filter((key) => !lit.includes(key))
      const [taken, drawn] = await Promise.all([
        lit.length === 0 ? undefined : shots.take(shelf, lit, Math.max(wait, filmHeadStart), filmAnswer),
        Promise.all(layered.map(async (key) => [key.slide, await onServer(key)] as const)),
      ])
      if (taken === "no painter" && drawn.length === 0) return taken
      const unlit = lit.map(({ slide }) => [slide, { failure: "refused", note: photoShotsNeedATab } as const] as const)
      return new Map<doom.NodeId, SlideShot>([
        ...drawn,
        ...(taken === undefined ? [] : taken === "no painter" ? unlit : taken),
      ])
    }
    const usually = pixels === usual && view === undefined
    const tabFirst = async (asked: readonly ScreenshotKey[]) => {
      const taken = usually && asked.length > 0 ? await shots.take(shelf, asked, wait, tabAnswer) : "no painter"
      const shown = new Map(taken === "no painter" ? [] : taken)
      for (const each of asked) if (!shown.has(each.slide)) shown.set(each.slide, await onServer(each))
      return shown
    }
    const soonest = async (asked: readonly ScreenshotKey[]) => {
      const shown = new Map<doom.NodeId, SlideShot>()
      if (asked.length === 0) return shown
      const ended = new AbortController()
      const taking = shots.take(shelf, asked, wait, tabAnswer, ended.signal).finally(() => ended.abort())
      for (const each of asked) {
        const landed = shots.landed(shelf, each, ended.signal)
        const server = shots.serverFree() ? onServer(each, true) : landed
        const first = await Promise.race([landed, server])
        const shot = typeof first === "string" ? first : ((await landed) ?? (await server))
        if (typeof shot === "string") shown.set(each.slide, shot)
        else {
          const taken = await taking
          shown.set(each.slide, (taken === "no painter" ? undefined : taken.get(each.slide)) ?? (await onServer(each)))
        }
      }
      ended.abort()
      return shown
    }
    const quick = usually && shots.leased(shelf) ? keys.filter(({ slide }) => serverDraws(fold, slide)) : []
    const [fast, rest] = await Promise.all([soonest(quick), tabFirst(keys.filter((each) => !quick.includes(each)))])
    return new Map(slides.map((slide) => [slide, fast.get(slide) ?? rest.get(slide)!]))
  }
}

export function deckMoments(shots: DeckScreenshots, email: string): NonNullable<DeckHost["moments"]> {
  return (deck, fold, slide) => shots.moments(shelfOf(deck, email), { slide, key: slideKey(fold, slide) })
}

export function deckSheet(shots: DeckScreenshots, email: string, large = false): NonNullable<DeckHost["sheet"]> {
  return (size, tiles) =>
    shots.pictures.sheet({
      account: email,
      size,
      tiles: tiles.map(({ number, shot }) => (shot === undefined ? { number } : { number, data: shot })),
      bytes: sheetBytes,
      large,
    })
}
