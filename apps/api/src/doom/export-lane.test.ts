import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { afterEach, describe, expect, it } from "vitest"

import { pictureLimits, ServerPictures } from "../picture/server-pictures.js"
import { FontSource } from "../platform/font-source.js"
import { DeckScreenshots } from "./deck-screenshots.js"

const theme = { ...testTheme, fonts: { heading: "Geist", body: "Geist" } }
const fonts = new FontSource(undefined, async () => {
  throw new Error("no network in this test")
})
const sources = { fonts, asset: async () => undefined }

const shaded = (layers: number): doom.TreeNode[] =>
  Array.from({ length: layers }, (_, at) => ({
    type: "shape",
    props: {
      box: { x: 0, y: 0, w: 1920, h: 1080, rotation: 0, flipH: false, flipV: false },
      opacity: 0.5,
      fills: [
        {
          kind: "gradient",
          shape: at % 2 === 0 ? "linear" : "radial",
          angle: at,
          stops: Array.from({ length: 16 }, (__, stop) => ({
            at: stop / 15,
            color: { var: stop % 2 === 0 ? "accent1" : "accent2" },
          })),
        },
      ],
    },
  }))

function deckOf(slides: number, layers: number) {
  const made = doom.doomFromTree({
    theme,
    slides: Array.from({ length: slides }, () => ({ children: shaded(layers) })),
  })
  return { fold: made.doom, slides: made.slides }
}

const long = deckOf(20, 200)
const slow = deckOf(1, 300)
const plain = deckOf(1, 1)

const open: ServerPictures[] = []
afterEach(async () => {
  await Promise.all(open.splice(0).map((each) => each.close()))
})

function lanes(memoryMb?: number) {
  const held = new DeckScreenshots()
  const made =
    memoryMb === undefined
      ? held
      : (() => {
          const limits = { ...pictureLimits, ms: 60_000, memoryMb }
          const pictures = new ServerPictures(limits)
          return { pictures, exports: new ServerPictures(limits, undefined, pictures) }
        })()
  open.push(made.exports, made.pictures)
  return made
}

const exported = (exports: ServerPictures, deck = long) =>
  exports.exportDeck({ account: "one@example.com", format: "png", sources, ...deck })
const shot = (pictures: ServerPictures, key: string, deck = plain) =>
  pictures.paint({ account: "two@example.com", key, fold: deck.fold, slide: deck.slides[0]!, sources })

describe("an export beside screenshots", () => {
  it("answers a screenshot asked for during a long export within the screenshot's own deadline", async () => {
    const { pictures, exports } = lanes()
    expect(await shot(pictures, "deck:before")).toEqual(expect.any(String))
    let exporting = true
    void exported(exports).then(() => (exporting = false))
    expect(exports.painting()).toBe(1)
    const started = performance.now()
    expect(await shot(pictures, "deck:during")).toEqual(expect.any(String))
    expect(performance.now() - started).toBeLessThan(pictureLimits.ms)
    expect(exporting).toBe(true)
  }, 60_000)

  it("tells an export queued behind a long one to ask again, without waiting for the long one to end", async () => {
    const exports = new ServerPictures({ ...pictureLimits, waitMs: 500 })
    open.push(exports)
    let exporting = true
    void exported(exports).then(() => (exporting = false))
    const other = { account: "two@example.com", format: "pdf", sources, ...plain } as const
    expect(await exports.exportDeck(other)).toEqual({ failure: "busy" })
    expect(exporting).toBe(true)
    expect(exports.painting()).toBe(1)
  }, 60_000)

  it("gives its memory up to a screenshot being painted, and says to ask again", async () => {
    const { pictures, exports } = lanes(340)
    const painted = shot(pictures, "deck:slow", slow)
    expect(await exported(exports, plain)).toEqual({ failure: "busy" })
    expect(await painted).toEqual(expect.any(String))
  }, 60_000)

  it("takes the memory a resting screenshot painter holds, and the painter starts again when asked", async () => {
    const { pictures, exports } = lanes(340)
    expect(await shot(pictures, "deck:before")).toEqual(expect.any(String))
    expect(await exported(exports, plain)).toHaveProperty("bytes")
    expect(await shot(pictures, "deck:after")).toEqual(expect.any(String))
  }, 60_000)
})
