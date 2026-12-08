import { createServer } from "node:http"
import { mkdtempSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import sharp from "sharp"
import { afterAll, describe, expect, it } from "vitest"

import { FontSource } from "../platform/font-source.js"
import { pictureLimits, ServerPictures, type PictureLimits, type PictureSources } from "./server-pictures.js"

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const theme = { ...testTheme, fonts: { heading: "Geist", body: "Geist" } }

type Child = Parameters<typeof doom.doomFromTree>[0]["slides"][number]["children"][number]

function deckOf(children: readonly Child[], size?: { readonly w: number; readonly h: number }) {
  const made = doom.doomFromTree({
    theme,
    ...(size === undefined ? {} : { size }),
    slides: [{ children: [...children] }],
  })
  return { fold: made.doom, slide: made.slides[0]! }
}

const titled = (words: string): Child => ({
  type: "shape",
  props: { box: box(120, 120, 1200, 300), text: doom.textFromMarkdown(words, "heading") },
})

const asked: string[] = []
const network: string[] = []
const fonts = new FontSource(undefined, async (url) => {
  network.push(String(url))
  throw new Error("no network in this test")
})

function sources(images: Readonly<Record<string, Uint8Array>> = {}): PictureSources {
  return {
    fonts,
    asset: async (name) => {
      asked.push(name)
      return images[name]
    },
  }
}

const painters: ServerPictures[] = []
function painter(limits: Partial<PictureLimits> = {}) {
  const made = new ServerPictures({ ...pictureLimits, ...limits })
  painters.push(made)
  return made
}

afterAll(async () => {
  await Promise.all(painters.map((each) => each.close()))
})

async function pixels(shot: unknown) {
  if (typeof shot !== "string") throw new Error(`no picture: ${JSON.stringify(shot)}`)
  const image = sharp(Buffer.from(shot, "base64"))
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true })
  return { info, data, format: (await image.metadata()).format }
}

describe("the server paints a slide when no tab can", () => {
  it("paints a JPEG at the tab's size, and paints a slide it already painted from memory", async () => {
    const pictures = painter()
    const { fold, slide } = deckOf([titled("Revenue grew 12% in the third quarter")])
    const first = await pictures.paint("deck:a", fold, slide, sources())
    const { info, format } = await pixels(first)
    expect(format).toBe("jpeg")
    expect([info.width, info.height]).toEqual([1280, 720])
    const started = performance.now()
    expect(await pictures.paint("deck:a", fold, slide, sources())).toBe(first)
    expect(performance.now() - started).toBeLessThan(50)
  })

  it("refuses a slide with more layers than it paints, at once and with the count", async () => {
    const pictures = painter()
    const { fold, slide } = deckOf(
      Array.from({ length: pictureLimits.layers + 1 }, (_, at) => ({
        type: "shape",
        props: { box: box(at % 1900, 10, 10, 10), fills: [{ kind: "solid", color: { var: "accent1" } }] },
      })),
    )
    const started = performance.now()
    const shot = await pictures.paint("deck:layers", fold, slide, sources())
    expect(performance.now() - started).toBeLessThan(500)
    expect(shot).toEqual({
      failure: "refused",
      note: `No screenshot of ${slide}: it is too heavy to paint without an open AirDesign tab (1,501 layers, at most 1,500). Use get for measured boxes and problems, or ask the person to open the deck.`,
    })
    expect(pictures.painting()).toBe(0)
  })

  it("stops a slide that paints past its deadline, then paints the next slide", async () => {
    const pictures = painter()
    const words = "Revenue grew in every region we serve this quarter ".repeat(78)
    const slow = deckOf(
      Array.from({ length: 1_400 }, (_, at) => ({
        type: "shape",
        props: {
          box: box((at % 50) * 38, Math.floor(at / 50) * 10, 300, 40),
          text: doom.textFromMarkdown(`${String(at)} ${words}`, "body"),
        },
      })),
    )
    const plain = deckOf([titled("After the slow slide")])
    const started = performance.now()
    const [stopped, next] = await Promise.all([
      pictures.paint("deck:slow", slow.fold, slow.slide, sources()),
      pictures.paint("deck:next", plain.fold, plain.slide, sources()),
    ])
    expect(stopped).toMatchObject({ failure: "refused" })
    expect((stopped as { note: string }).note).toContain("(painting took over 5 s)")
    expect(performance.now() - started).toBeLessThan(pictureLimits.ms + 4_000)
    expect((await pixels(next)).format).toBe("jpeg")
  }, 20_000)

  it("stops a slide whose painter grows past its memory, and a painter that runs out of heap", async () => {
    const pictures = painter({ ms: 120_000 })
    const huge = await sharp({
      create: { width: 6_000, height: 6_000, channels: 3, background: { r: 51, g: 102, b: 153 } },
    })
      .png()
      .toBuffer()
    const names = Array.from({ length: 12 }, (_, at) => String(at).padStart(64, "a"))
    const bomb = deckOf(
      names.map((asset, at) => ({
        type: "shape",
        props: { box: box(at * 150, 0, 150, 1080), fills: [{ kind: "image", asset, fit: "fill" }] },
      })),
    )
    const grown = await pictures.paint(
      "deck:bomb",
      bomb.fold,
      bomb.slide,
      sources(Object.fromEntries(names.map((name) => [name, new Uint8Array(huge)]))),
    )
    expect(grown).toMatchObject({ failure: "refused" })
    expect((grown as { note: string }).note).toContain("(painting needed over 1,024 MB)")
    const plain = deckOf([titled("Heap")])
    const starved = await painter({ heapMb: 4 }).paint("deck:heap", plain.fold, plain.slide, sources())
    expect((starved as { note: string }).note).toContain("(painting needed over 1,024 MB)")
  }, 60_000)

  it("refuses past its queue and paints every slide it took", async () => {
    const pictures = painter({ waiting: 2 })
    const decks = Array.from({ length: 5 }, (_, at) => deckOf([titled(`Slide ${String(at)}`)]))
    const shots = await Promise.all(
      decks.map(({ fold, slide }, at) => pictures.paint(`deck:q${String(at)}`, fold, slide, sources())),
    )
    const refused = shots.filter((shot) => typeof shot !== "string")
    expect(shots.filter((shot) => typeof shot === "string")).toHaveLength(3)
    expect(refused).toHaveLength(2)
    expect((refused[0] as { note: string }).note).toContain(
      "the server is painting other slides. Ask again in a few seconds",
    )
  })

  it("fetches nothing from outside, reads no local file, and reads pictures only by their SHA-256", async () => {
    const heard: string[] = []
    const server = createServer((req, res) => {
      heard.push(String(req.url))
      res.end()
    })
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve))
    const { port } = server.address() as { port: number }
    const outside = `http://127.0.0.1:${String(port)}`
    const folder = mkdtempSync(path.join(tmpdir(), "picture-"))
    const red = path.join(folder, "red.png")
    writeFileSync(
      red,
      await sharp({ create: { width: 200, height: 100, channels: 3, background: { r: 255, g: 0, b: 0 } } })
        .png()
        .toBuffer(),
    )
    const svgHash = "f".repeat(64)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="200" height="100">
<style>@import url("${outside}/svg-css");</style>
<image href="${outside}/svg-image.png" width="200" height="100"/>
<image xlink:href="file://${red}" width="200" height="100"/>
<image href="${red}" width="200" height="100"/>
<rect width="200" height="100" fill="url(${outside}/svg-fill#g)" opacity="0.1"/>
</svg>`
    const fill = (asset: string, y: number): Child => ({
      type: "shape",
      props: { box: box(100, y, 800, 200), fills: [{ kind: "image", asset, fit: "fill" }] },
    })
    const made = doom.doomFromTree({
      theme: { ...theme, fonts: { heading: "Geist", body: `Inter", url(${outside}/font) format("woff"), "x` } },
      slides: [
        {
          children: [
            fill(`${outside}/asset`, 0),
            fill(`x"),url("${outside}/css-asset`, 220),
            fill(svgHash, 440),
            fill("../../../../etc/passwd", 660),
            {
              type: "shape",
              props: { box: box(1000, 100, 800, 200), text: doom.textFromMarkdown(`[Click](${outside}/link)`, "body") },
            },
          ],
        },
      ],
    })
    try {
      const shot = await painter().paint(
        "deck:ssrf",
        made.doom,
        made.slides[0]!,
        sources({ [svgHash]: new TextEncoder().encode(svg) }),
      )
      const { data, info } = await pixels(shot)
      let reddest = 0
      for (let at = 0; at < data.length; at += info.channels)
        if (data[at]! > 200 && data[at + 1]! < 60 && data[at + 2]! < 60) reddest += 1
      expect(reddest).toBe(0)
      expect(heard).toEqual([])
      expect(network).toEqual([])
      expect(asked.every((name) => /^[0-9a-f]{64}$/.test(name))).toBe(true)
      expect(asked).toContain(svgHash)
    } finally {
      server.close()
    }
  })

  it("keeps a picture of a slide of any size inside 1,280 by 2,560 pixels", async () => {
    const pictures = painter()
    for (const size of [
      { w: 100_000, h: 100_000 },
      { w: 100, h: 100_000 },
      { w: 1_080, h: 1_920 },
    ]) {
      const { fold, slide } = deckOf(
        [
          {
            type: "shape",
            props: { box: box(0, 0, size.w, size.h), fills: [{ kind: "solid", color: { var: "accent1" } }] },
          },
        ],
        size,
      )
      const { info } = await pixels(
        await pictures.paint(`deck:${String(size.w)}x${String(size.h)}`, fold, slide, sources()),
      )
      expect(info.width).toBeLessThanOrEqual(1_280)
      expect(info.height).toBeLessThanOrEqual(2_560)
      expect(Math.abs(info.width / info.height - size.w / size.h)).toBeLessThan(0.05 * (size.w / size.h) + 0.01)
    }
  })
})
