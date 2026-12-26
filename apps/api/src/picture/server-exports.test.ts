import { pngName, pngSize } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { unzipSync } from "fflate"
import sharp from "sharp"
import { afterAll, describe, expect, it } from "vitest"

import { FontSource } from "../platform/font-source.js"
import { pictureLimits, ServerPictures, type PictureSources } from "./server-pictures.js"

const box = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const theme = { ...testTheme, fonts: { heading: "Geist", body: "Geist" } }
const fonts = new FontSource(undefined, async () => {
  throw new Error("no network in this test")
})
const sources: PictureSources = { fonts, asset: async () => undefined }

type Ids = Readonly<Record<string, doom.NodeId>>

const titled = (words: string, y = 30, link: (ids: Ids) => string | undefined = () => undefined) => ({
  type: "shape" as const,
  props: (ids: Ids) => {
    const target = link(ids)
    return {
      box: box(30, y, 400, 60),
      text: doom.textFromMarkdown(words, "heading"),
      ...(target === undefined ? {} : { link: target }),
    }
  },
})

const made = doom.doomFromTree({
  theme,
  name: "Q3: Board",
  size: { w: 480, h: 270 },
  slides: [
    ...["one", "two", "three", "four"].map((name) => ({ name, children: [titled(`Slide ${name}`)] })),
    {
      name: "five",
      children: [titled("Back to two", 30, (ids) => ids.two), titled("Our site", 150, () => "https://example.com")],
    },
  ],
})
const { slides } = made

type Link = { readonly url?: string; readonly dest?: readonly [{ readonly num: number; readonly gen: number }] }

const pictures = new ServerPictures({ ...pictureLimits, ms: 60_000 })
afterAll(() => pictures.close())

const exported = async (format: "pdf" | "png" | "pptx", asked: readonly doom.NodeId[] = slides) => {
  const answer = await pictures.exportDeck({
    account: "one@example.com",
    fold: made.doom,
    format,
    slides: asked,
    sources,
  })
  if (!("bytes" in answer)) throw new Error(`no file: ${JSON.stringify(answer)}`)
  return answer
}

describe("the server exports a deck when an agent asks", () => {
  it("writes every asked slide as one page of a PDF named after the deck, with its links kept", async () => {
    const { file, bytes } = await exported("pdf")
    expect(file).toBe("Q3 Board.pdf")
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs")
    const task = pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 })
    try {
      const document = await task.promise
      expect(document.numPages).toBe(5)
      const links = (await (await document.getPage(5)).getAnnotations()) as readonly Link[]
      expect(links.map(({ url }) => url ?? "page").sort()).toEqual(["https://example.com/", "page"])
      const inside = links.find(({ dest }) => dest !== undefined)?.dest?.[0]
      expect(inside === undefined ? -1 : await document.getPageIndex(inside)).toBe(1)
    } finally {
      await task.destroy()
    }
  }, 60_000)

  it("zips one PNG per slide at the person's size, each named by its slide number", async () => {
    const { file, bytes } = await exported("png")
    expect(file).toBe("Q3 Board.zip")
    const entries = unzipSync(bytes)
    expect(Object.keys(entries).sort()).toEqual(
      [1, 2, 3, 4, 5].map((number) => pngName("Q3: Board", "deck", number, 5)),
    )
    const { w, h } = pngSize(doom.deckOf(made.doom).size, undefined)
    for (const png of Object.values(entries)) {
      const { format, width, height } = await sharp(png).metadata()
      expect([format, width, height]).toEqual(["png", w, h])
    }
  }, 60_000)

  it("names a page file's zip and PNGs with its own word when its name holds nothing a file name can", async () => {
    const [file, slide] = [doom.nodeId("n:1"), slides[0]!]
    const paged = doom.applyEdit(doom.emptyDoom, {
      ...made.edit,
      rev: doom.rev(1),
      writes: [
        ...made.edit.writes.filter(({ prop, node }) => !(prop === "name" && node === file)),
        { node: file, prop: "name", value: "???" },
        { node: file, prop: "product", value: "page" },
      ],
    } as doom.Edit & { readonly rev: doom.Rev })
    if (doom.isRefusal(paged)) throw new Error(JSON.stringify(paged))
    const names = async (format: "pdf" | "png" | "pptx") => {
      const answer = await pictures.exportDeck({
        account: "one@example.com",
        fold: paged,
        format,
        slides: [slide],
        sources,
      })
      return "file" in answer ? answer.file : answer
    }
    expect([await names("pdf"), await names("png"), await names("pptx")]).toEqual([
      "Blank page.pdf",
      "Blank page 1.png",
      "Blank page.pptx",
    ])
  }, 60_000)

  it("gives one slide as its own PNG, numbered as the deck numbers it", async () => {
    const { file, bytes } = await exported("png", [slides[2]!])
    expect(file).toBe("Q3 Board 3.png")
    expect((await sharp(bytes).metadata()).format).toBe("png")
  }, 60_000)

  it("writes every asked slide into a PPTX named after the deck", async () => {
    const { file, bytes } = await exported("pptx")
    expect(file).toBe("Q3 Board.pptx")
    const names = Object.keys(unzipSync(bytes)).filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    expect(names.sort()).toEqual([1, 2, 3, 4, 5].map((number) => `ppt/slides/slide${String(number)}.xml`))
  }, 60_000)

  it("keeps a PPTX's PNG as it is, and draws its WebP, SVG and icons as PNGs with the SVG beside them", async () => {
    const plain = sharp({ create: { width: 40, height: 20, channels: 3, background: { r: 0, g: 90, b: 200 } } })
    const [png, webp] = await Promise.all([plain.clone().png().toBuffer(), plain.clone().webp().toBuffer()])
    const svg =
      '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script><rect width="10" height="10"/></svg>'
    const stored: Readonly<Record<string, Uint8Array>> = {
      ["a".repeat(64)]: new Uint8Array(png),
      ["b".repeat(64)]: new Uint8Array(webp),
      ["c".repeat(64)]: new TextEncoder().encode(svg),
    }
    const pictured = doom.doomFromTree({
      theme,
      name: "Pictures",
      slides: [
        {
          children: [
            ...Object.keys(stored).map((asset, at) => ({
              type: "shape" as const,
              props: {
                box: box(at * 300, 0, 200, 200),
                fills: [{ kind: "image" as const, asset, fit: "fill" as const }],
              },
            })),
            ...["lucide/trending-up", "aws/lambda"].map((name, at) => ({
              type: "shape" as const,
              props: {
                box: box(at * 300, 400, 200, 200),
                geometry: { kind: "icon" as const, name },
                strokes: [{ kind: "solid" as const, color: { var: "text" as const } }],
              },
            })),
          ],
        },
      ],
    })
    const answer = await pictures.exportDeck({
      account: "one@example.com",
      fold: pictured.doom,
      format: "pptx",
      slides: pictured.slides,
      sources: { fonts, asset: async (name) => stored[name] },
    })
    if (!("bytes" in answer)) throw new Error(JSON.stringify(answer))
    const media = Object.entries(unzipSync(answer.bytes)).filter(([name]) => name.startsWith("ppt/media/"))
    const pngs = media.filter(([name]) => name.endsWith(".png"))
    const drawings = media.filter(([name]) => name.endsWith(".svg")).map(([, bytes]) => new TextDecoder().decode(bytes))
    expect(pngs).toHaveLength(5)
    expect(pngs.some(([, bytes]) => Buffer.from(bytes).equals(png))).toBe(true)
    for (const [, bytes] of pngs) expect((await sharp(bytes).metadata()).format).toBe("png")
    expect(drawings).toHaveLength(3)
    expect(drawings.filter((drawing) => drawing.includes('width="10"'))).toHaveLength(1)
    expect(drawings.join("")).not.toContain("script")
    for (const drawing of drawings)
      expect((await sharp(Buffer.from(drawing)).stats()).channels.at(-1)?.max).toBeGreaterThan(128)
  }, 60_000)

  it("shows a blurred layer soft in a PNG, and as one soft picture in a PPTX", async () => {
    const soft = doom.doomFromTree({
      theme,
      size: { w: 480, h: 270 },
      slides: [
        {
          children: [
            {
              type: "shape",
              name: "Glow",
              props: {
                box: box(140, 85, 200, 100),
                fills: [{ kind: "solid", color: { var: "text" } }],
                geometry: { kind: "ellipse" },
                effects: [{ kind: "layerBlur", radius: 40 }],
              },
            },
          ],
        },
      ],
    })
    const file = async (format: "png" | "pptx") => {
      const answer = await pictures.exportDeck({
        account: "one@example.com",
        fold: soft.doom,
        format,
        slides: soft.slides,
        sources,
      })
      if (!("bytes" in answer)) throw new Error(JSON.stringify(answer))
      return answer.bytes
    }
    const png = sharp(await file("png"))
      .resize(480, 270)
      .greyscale()
    const { data } = await png.raw().toBuffer({ resolveWithObject: true })
    const [middle, inside, outside, far] = [240, 330, 350, 440].map((x) => data[135 * 480 + x]!)
    expect(middle).toBeLessThan(inside!)
    expect(inside).toBeLessThan(outside! - 10)
    expect(outside).toBeLessThan(far! - 10)
    const parts = unzipSync(await file("pptx"))
    const slide = new TextDecoder().decode(parts["ppt/slides/slide1.xml"])
    expect(slide).toContain('name="Glow"')
    expect(slide.match(/<p:pic>/g)).toHaveLength(1)
    expect(slide).not.toContain('prst="ellipse"')
    const media = Object.keys(parts).filter((name) => name.startsWith("ppt/media/"))
    expect(media).toHaveLength(1)
    const { data: alpha, info } = await sharp(parts[media[0]!])
      .extractChannel("alpha")
      .raw()
      .toBuffer({ resolveWithObject: true })
    const across = [0, 0.25, 0.5].map(
      (x) => alpha[Math.floor(info.height / 2) * info.width + Math.floor(info.width * x)]!,
    )
    expect(across[0]).toBeLessThan(8)
    expect(across[1]).toBeGreaterThan(across[0]!)
    expect(across[2]).toBeGreaterThan(across[1]!)
  }, 60_000)

  it.each(["pdf", "pptx"] as const)(
    "fails a %s whose picture could not be read, never leaving it out",
    async (format) => {
      const pictured = doom.doomFromTree({
        theme,
        slides: [
          {
            children: [
              {
                type: "shape",
                props: { box: box(0, 0, 200, 200), fills: [{ kind: "image", asset: "d".repeat(64), fit: "fill" }] },
              },
            ],
          },
        ],
      })
      const asset = async () => Promise.reject(new Error("storage"))
      const ask = { account: "one@example.com", fold: pictured.doom, format, slides: pictured.slides }
      expect(await pictures.exportDeck({ ...ask, sources: { fonts, asset } })).toEqual({ failure: "failed" })
    },
    60_000,
  )
})

describe("a PNG export of many slides", () => {
  const ask = { account: "one@example.com", fold: made.doom, slides, sources }

  it("stops when the file grows past its size, then exports again", async () => {
    const small = new ServerPictures({ ...pictureLimits, ms: 60_000, fileMb: 0.03 })
    try {
      expect(await small.exportDeck({ ...ask, format: "png" })).toEqual({
        failure: "heavy",
        why: "the file grew past 0.03 MB",
      })
      expect(await small.exportDeck({ ...ask, format: "pdf" })).toHaveProperty("file", "Q3 Board.pdf")
    } finally {
      await small.close()
    }
  }, 60_000)

  it("joins the slides of this export in order, and none left over from the one before", async () => {
    const late = new ServerPictures(pictureLimits, new URL("./testing/late-part-child.ts", import.meta.url))
    try {
      expect(await late.exportDeck({ ...ask, format: "png" })).toEqual({
        file: "Deck.zip",
        bytes: Buffer.from([1, 2, 3]),
      })
    } finally {
      await late.close()
    }
  }, 30_000)
})

describe("the server exports a page at the size a person prints or posts", () => {
  const made = (size: { readonly w: number; readonly h: number; readonly product?: doom.Product }, pages = 1) =>
    doom.doomFromTree({
      theme,
      name: "Sheet",
      size,
      slides: Array.from({ length: pages }, () => ({ children: [titled("Hello")] })),
    })
  const a4 = { w: 1414, h: 2000, product: "page" } as const
  const poster = { w: 2000, h: 2828, product: "page" } as const
  const square = { w: 1080, h: 1080, product: "page" } as const
  const file = async (format: "pdf" | "png", { doom: fold, slides }: doom.Grown) => {
    const answer = await pictures.exportDeck({ account: "one@example.com", fold, format, slides, sources })
    if (!("bytes" in answer)) throw new Error(JSON.stringify(answer))
    return answer
  }
  const pixels = async (png: Uint8Array) => {
    const { width, height } = await sharp(png).metadata()
    return [width, height]
  }

  it.each([
    ["an A4 page", a4, [210, 297]],
    ["a poster", poster, [297, 420]],
    ["a square page", square, [285.75, 285.75]],
    ["a deck", { w: 1920, h: 1080 }, [508, 285.75]],
    ["a deck of A4's pixels", { w: 1414, h: 2000 }, [374.121, 529.167]],
  ] as const)(
    "writes %s as a PDF of that many millimetres",
    async (_name, size, paper) => {
      const { bytes } = await file("pdf", made(size, 2))
      const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs")
      const task = pdfjs.getDocument({ data: bytes.slice(), verbosity: 0 })
      try {
        const document = await task.promise
        expect(document.numPages).toBe(2)
        for (const number of [1, 2]) {
          const [left, bottom, right, top] = (await document.getPage(number)).view as [number, number, number, number]
          expect([left, bottom]).toEqual([0, 0])
          expect((right * 25.4) / 72).toBeCloseTo(paper[0], 2)
          expect((top * 25.4) / 72).toBeCloseTo(paper[1], 2)
        }
      } finally {
        await task.destroy()
      }
    },
    60_000,
  )

  it.each([
    ["an A4 page", a4, [2828, 4000]],
    ["a square page", square, [1080, 1080]],
    ["a deck", { w: 1920, h: 1080 }, [3840, 2160]],
  ] as const)(
    "draws %s as a PNG of that many pixels",
    async (_name, size, expected) => {
      const { file: name, bytes } = await file("png", made(size))
      expect(name).toBe("Sheet 1.png")
      expect(await pixels(bytes)).toEqual(expected)
    },
    60_000,
  )

  it("zips the pages of a file that has several", async () => {
    const { file: name, bytes } = await file("png", made(square, 3))
    expect(name).toBe("Sheet.zip")
    const entries = unzipSync(bytes)
    expect(Object.keys(entries).sort()).toEqual([1, 2, 3].map((number) => pngName("Sheet", "page", number, 3)))
    for (const png of Object.values(entries)) expect(await pixels(png)).toEqual([1080, 1080])
  }, 60_000)
})
