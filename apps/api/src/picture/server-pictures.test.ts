import { createServer } from "node:http"
import { mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import sharp from "sharp"
import { afterAll, describe, expect, it } from "vitest"

import { FontSource } from "../platform/font-source.js"
import {
  pictureLimits,
  ServerPictures,
  type PictureLimits,
  type PictureRequest,
  type PictureSources,
} from "./server-pictures.js"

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

const request = (
  key: string,
  fold: doom.Doom,
  slide: doom.NodeId,
  from: PictureSources,
  account = "one@example.com",
): PictureRequest => ({ account, key, fold, slide, sources: from })

const painters: ServerPictures[] = []
function painter(limits: Partial<PictureLimits> = {}, file?: URL) {
  const made = new ServerPictures({ ...pictureLimits, ms: 20_000, ...limits }, file)
  painters.push(made)
  return made
}

afterAll(async () => {
  await Promise.all(painters.map((each) => each.close()))
})

function childrenOf(pid: number): string[] {
  return readdirSync(`/proc/${String(pid)}/task`).flatMap((task) =>
    readFileSync(`/proc/${String(pid)}/task/${task}/children`, "utf8")
      .trim()
      .split(" ")
      .filter(Boolean),
  )
}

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
    const first = await pictures.paint(request("deck:a", fold, slide, sources()))
    const { info, format } = await pixels(first)
    expect(format).toBe("jpeg")
    expect([info.width, info.height]).toEqual([1280, 720])
    const started = performance.now()
    expect(await pictures.paint(request("deck:a", fold, slide, sources()))).toBe(first)
    expect(performance.now() - started).toBeLessThan(50)
  }, 30_000)

  it("paints a slide drawn with three thousand small strokes", async () => {
    const pictures = painter({ ms: 60_000 })
    const { fold, slide } = deckOf(
      Array.from({ length: 3_000 }, (_, at) => ({
        type: "shape",
        props: {
          box: box(40 + (at % 75) * 24, 40 + Math.floor(at / 75) * 15, 6, 8),
          geometry: { kind: "path", d: at % 2 ? "M0 0L1 1" : "M0 1L1 0" },
          fills: [],
          strokes: [{ kind: "solid", color: { var: "text" } }],
          stroke: { weight: 0.75, align: "center", dash: "solid" },
        },
      })),
    )
    const { info } = await pixels(await pictures.paint(request("deck:strokes", fold, slide, sources())))
    expect([info.width, info.height]).toEqual([1280, 720])
  }, 60_000)

  it("stops a slide that paints past its deadline, then paints the next slide", async () => {
    const ms = 2_000
    const pictures = painter({ ms })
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
      pictures.paint(request("deck:slow", slow.fold, slow.slide, sources())),
      pictures.paint(request("deck:next", plain.fold, plain.slide, sources())),
    ])
    expect(stopped).toMatchObject({ failure: "refused" })
    expect((stopped as { note: string }).note).toContain("(painting took over 2 s)")
    expect(performance.now() - started).toBeLessThan(ms + 4_000)
    expect((await pixels(next)).format).toBe("jpeg")
  }, 20_000)

  it("stops a slide whose painter grows past its memory, and a painter that runs out of heap", async () => {
    const pictures = painter({ memoryMb: 400, ms: 120_000 })
    const huge = await sharp({
      create: { width: 6_000, height: 6_000, channels: 3, background: { r: 51, g: 102, b: 153 } },
    })
      .png()
      .toBuffer()
    const names = Array.from({ length: 4 }, (_, at) => String(at).padStart(64, "a"))
    const bomb = deckOf(
      names.map((asset, at) => ({
        type: "shape",
        props: { box: box(at * 450, 0, 450, 1080), fills: [{ kind: "image", asset, fit: "fill" }] },
      })),
    )
    const grown = await pictures.paint(
      request(
        "deck:bomb",
        bomb.fold,
        bomb.slide,
        sources(Object.fromEntries(names.map((name) => [name, new Uint8Array(huge)]))),
      ),
    )
    expect(grown).toMatchObject({ failure: "refused" })
    expect((grown as { note: string }).note).toContain("(painting needed over 400 MB)")
    const plain = deckOf([titled("Heap")])
    const starved = await painter({ heapMb: 4 }).paint(request("deck:heap", plain.fold, plain.slide, sources()))
    expect(starved).toMatchObject({ failure: "refused" })
  }, 60_000)

  it("stops a painter past its memory while the API is too busy to look", async () => {
    const pictures = painter({ memoryMb: 300, ms: 120_000 })
    const shaded = deckOf(
      Array.from({ length: 1_000 }, (_, at) => ({
        type: "shape" as const,
        props: {
          box: box(0, 0, 1920, 1080),
          opacity: 0.5,
          fills: [
            {
              kind: "gradient" as const,
              shape: at % 2 === 0 ? ("linear" as const) : ("radial" as const),
              angle: at,
              stops: Array.from({ length: 16 }, (_, stop) => ({
                at: stop / 15,
                color: { var: stop % 2 === 0 ? "accent1" : "accent2" },
              })),
            },
          ],
        },
      })),
    )
    const before = new Set(childrenOf(process.pid))
    const shot = pictures.paint(request("deck:busy", shaded.fold, shaded.slide, sources()))
    const [pid] = childrenOf(process.pid).filter((each) => !before.has(each))
    const residentMb = () =>
      Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${String(pid)}/status`, "utf8"))?.[1]) / 1024
    await expect.poll(residentMb, { timeout: 30_000, interval: 5 }).toBeGreaterThan(200)
    const busy = new Int32Array(new SharedArrayBuffer(4))
    const until = performance.now() + 40_000
    let state = "R"
    while (state !== "Z" && state !== "gone" && performance.now() < until) {
      Atomics.wait(busy, 0, 0, 25)
      try {
        state = readFileSync(`/proc/${String(pid)}/stat`, "utf8").split(") ")[1]?.[0] ?? "gone"
      } catch {
        state = "gone"
      }
    }
    expect(state).toBe("Z")
    expect(await shot).toMatchObject({ failure: "refused", note: expect.stringContaining("over 300 MB") })
  }, 60_000)

  it("refuses past its queue and paints every slide it took", async () => {
    const pictures = painter({ waiting: 2 })
    const decks = Array.from({ length: 5 }, (_, at) => deckOf([titled(`Slide ${String(at)}`)]))
    const shots = await Promise.all(
      decks.map(({ fold, slide }, at) => pictures.paint(request(`deck:q${String(at)}`, fold, slide, sources()))),
    )
    const refused = shots.filter((shot) => typeof shot !== "string")
    expect(shots.filter((shot) => typeof shot === "string")).toHaveLength(3)
    expect(refused).toHaveLength(2)
    expect((refused[0] as { note: string }).note).toContain(
      "the server is painting other slides. Ask again in a few seconds",
    )
  }, 30_000)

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
        request("deck:ssrf", made.doom, made.slides[0]!, sources({ [svgHash]: new TextEncoder().encode(svg) })),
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
  }, 30_000)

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
        await pictures.paint(request(`deck:${String(size.w)}x${String(size.h)}`, fold, slide, sources())),
      )
      expect(info.width).toBeLessThanOrEqual(1_280)
      expect(info.height).toBeLessThanOrEqual(2_560)
      expect(Math.abs(info.width / info.height - size.w / size.h)).toBeLessThan(0.05 * (size.w / size.h) + 0.01)
    }
  }, 30_000)

  it("paints a hairline thinner than a pixel lighter than a one pixel line, as a tab does", async () => {
    const pictures = painter()
    const line = (y: number, weight: number): Child => ({
      type: "shape",
      props: {
        box: box(100, y, 1700, 0),
        geometry: { kind: "path", d: "M0 0L1 0" },
        fills: [],
        strokes: [{ kind: "solid", color: { var: "text" } }],
        stroke: { weight, align: "center", dash: "solid" },
      },
    })
    const { fold, slide } = deckOf([line(300.5, 0.25), line(700.5, 1)])
    const { info, data } = await pixels(await pictures.paint(request("deck:hairlines", fold, slide, sources())))
    const scale = info.width / 1920
    const ink = (y: number) => {
      let total = 0
      for (let x = 200; x < info.width - 200; x += 1)
        for (let row = Math.round(y * scale) - 4; row <= Math.round(y * scale) + 4; row += 1) {
          const at = (row * info.width + x) * info.channels
          total += 255 * 3 - data[at]! - data[at + 1]! - data[at + 2]!
        }
      return total
    }
    expect(ink(300.5) / ink(700.5)).toBeGreaterThan(0.15)
    expect(ink(300.5) / ink(700.5)).toBeLessThan(0.4)
  }, 30_000)

  it("keeps a place in the queue for a second account while the first keeps asking", async () => {
    const pictures = painter()
    const decks = Array.from({ length: 9 }, (_, at) => deckOf([titled(`Slide ${String(at)}`)]))
    const first = decks
      .slice(0, 8)
      .map(({ fold, slide }, at) =>
        pictures.paint(request(`deck:one${String(at)}`, fold, slide, sources(), "one@example.com")),
      )
    const other = decks[8]!
    const second = pictures.paint(request("deck:two", other.fold, other.slide, sources(), "two@example.com"))
    const shots = await Promise.all(first)
    expect(shots.filter((shot) => typeof shot === "string")).toHaveLength(5)
    expect(shots.filter((shot) => typeof shot !== "string")).toHaveLength(3)
    expect((await pixels(await second)).format).toBe("jpeg")
  }, 30_000)

  it("serves accounts in turn, so one account's flood holds another's picture behind one slide", async () => {
    const pictures = painter()
    const decks = Array.from({ length: 6 }, (_, at) => deckOf([titled(`Slide ${String(at)}`)]))
    const order: string[] = []
    const ask = (key: string, at: number, account: string) =>
      pictures.paint(request(key, decks[at]!.fold, decks[at]!.slide, sources(), account)).then((shot) => {
        order.push(key)
        return shot
      })
    const flood = [0, 1, 2, 3, 4].map((at) => ask(`deck:flood${String(at)}`, at, "one@example.com"))
    const other = ask("deck:other", 5, "two@example.com")
    await Promise.all([...flood, other])
    expect(order.indexOf("deck:other")).toBe(1)
    expect((await pixels(await other)).format).toBe("jpeg")
  }, 30_000)

  it("takes a slide from an account with nothing waiting when three accounts fill the queue", async () => {
    const pictures = painter()
    const decks = Array.from({ length: 14 }, (_, at) => deckOf([titled(`Slide ${String(at)}`)]))
    const accounts = ["a", "a", "a", "a", "a", "b", "b", "b", "b", "c", "c", "c", "c"]
    const filled = accounts.map((account, at) =>
      pictures.paint(
        request(`deck:full${String(at)}`, decks[at]!.fold, decks[at]!.slide, sources(), `${account}@example.com`),
      ),
    )
    const late = pictures.paint(request("deck:late", decks[13]!.fold, decks[13]!.slide, sources(), "d@example.com"))
    expect((await pixels(await late)).format).toBe("jpeg")
    expect((await Promise.all(filled)).every((shot) => typeof shot === "string")).toBe(true)
  }, 60_000)

  it("marks the painter as the process the kernel ends first when memory runs out", async () => {
    const pictures = painter()
    const { fold, slide } = deckOf([titled("Kernel order")])
    expect(typeof (await pictures.paint(request("deck:oom", fold, slide, sources())))).toBe("string")
    const children = childrenOf(process.pid).filter((pid) =>
      readFileSync(`/proc/${pid}/cmdline`, "utf8").includes("picture-child"),
    )
    expect(children.length).toBeGreaterThan(0)
    for (const pid of children) expect(readFileSync(`/proc/${pid}/oom_score_adj`, "utf8").trim()).toBe("1000")
  }, 30_000)

  it("gives back every byte after each kill and leaves no painter running", async () => {
    const pictures = painter({ ms: 1_000 })
    const gradients = deckOf(
      Array.from({ length: 1_000 }, (_, at) => ({
        type: "shape",
        props: {
          box: box(0, 0, 1920, 1080),
          opacity: 0.5,
          fills: [
            {
              kind: "gradient",
              shape: at % 2 === 0 ? "linear" : "radial",
              angle: at,
              stops: Array.from({ length: 16 }, (_, stop) => ({
                at: stop / 15,
                color: { var: stop % 2 === 0 ? "accent1" : "accent2" },
              })),
            },
          ],
        },
      })),
    )
    const resident: number[] = []
    for (let round = 0; round < 5; round += 1) {
      const shot = await pictures.paint(request(`deck:g${String(round)}`, gradients.fold, gradients.slide, sources()))
      expect((shot as { note: string }).note).toContain("(painting took over 1 s)")
      resident.push(process.memoryUsage.rss())
    }
    expect(resident.at(-1)! - resident[0]!).toBeLessThan(27_000_000)
    await Promise.all(painters.map((each) => each.close()))
    await expect.poll(() => childrenOf(process.pid)).toEqual([])
  }, 60_000)

  it("refuses plainly when the painter cannot start or dies as it loads, and keeps answering", async () => {
    const plain = deckOf([titled("Still answering")])
    const missing = painter({}, new URL("./testing/no-such-child.ts", import.meta.url))
    const broken = painter({}, new URL("./testing/no-canvas-child.ts", import.meta.url))
    for (const pictures of [missing, broken]) {
      const shot = await pictures.paint(request("deck:dead", plain.fold, plain.slide, sources()))
      expect((shot as { note: string }).note).toContain("the server could not paint it without an open AirDesign tab")
      const again = await pictures.paint(request("deck:dead-again", plain.fold, plain.slide, sources()))
      expect(again).toMatchObject({ failure: "refused" })
    }
    expect(
      (await pixels(await painter().paint(request("deck:alive", plain.fold, plain.slide, sources())))).format,
    ).toBe("jpeg")
  }, 30_000)

  it("paints an icon inside the painter, with no icon code in the API", async () => {
    const { fold, slide } = deckOf([
      { type: "shape", props: { box: box(120, 120, 400, 400), geometry: { kind: "icon", name: "aws/lambda" } } },
    ])
    const { data, info } = await pixels(await painter().paint(request("deck:icon", fold, slide, sources())))
    let orange = 0
    for (let at = 0; at < data.length; at += info.channels)
      if (data[at]! > 200 && data[at + 1]! > 80 && data[at + 1]! < 160 && data[at + 2]! < 60) orange += 1
    expect(orange).toBeGreaterThan(10_000)
  }, 30_000)
})
