import type { ScreenshotView } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import sharp from "sharp"
import { afterAll, describe, expect, it } from "vitest"

import { FontSource } from "../platform/font-source.js"
import { pictureLimits, ServerPictures } from "./server-pictures.js"

const fonts = new FontSource(undefined, async () => {
  throw new Error("no network in this test")
})
const pictures = new ServerPictures()

afterAll(async () => {
  await pictures.close()
})

const box = (x: number, y: number, w: number, h: number, rotation = 0) => ({
  x,
  y,
  w,
  h,
  rotation,
  flipH: false,
  flipV: false,
})
const solid = (color: "text" | "background"): doom.Paint => ({ kind: "solid", color: { var: color } })
const shape = (at: ReturnType<typeof box>, color: "text" | "background" = "text"): doom.TreeNode => ({
  type: "shape",
  props: { box: at, geometry: { kind: "rect" }, fills: [solid(color)] },
})

function deckOf(children: doom.TreeNode[], size?: { w: number; h: number }) {
  const made = doom.doomFromTree({
    theme: { ...testTheme, fonts: { heading: "Geist", body: "Geist" } },
    ...(size === undefined ? {} : { size }),
    slides: [{ children }],
  })
  const slide = made.slides[0]!
  return { fold: made.doom, slide, layers: doom.descendantsOf(made.doom, slide).map(({ id }) => id) }
}

let asked = 0
const paint = (
  { fold, slide }: Pick<ReturnType<typeof deckOf>, "fold" | "slide">,
  view?: ScreenshotView,
  width = 1280,
) =>
  pictures.paint({
    account: "one@example.com",
    key: String((asked += 1)),
    fold,
    slide,
    width,
    ...(view === undefined ? {} : { view }),
    sources: { fonts, asset: async () => undefined },
  })

async function seen(shot: unknown) {
  if (typeof shot !== "string") throw new Error(`no picture: ${JSON.stringify(shot)}`)
  const { data, info } = await sharp(Buffer.from(shot, "base64"))
    .greyscale()
    .raw()
    .toBuffer({ resolveWithObject: true })
  const grey = (x: number, y: number) => data[Math.round(y) * info.width + Math.round(x)]!
  const row = (y: number) => Array.from({ length: info.width }, (_, x) => grey(x, y))
  return { size: [info.width, info.height], width: info.width, height: info.height, grey, row }
}

describe("a zoomed screenshot", () => {
  it("fills the picture with a 40 px layer and a small margin, drawn sharp and not scaled up", async () => {
    const deck = deckOf([shape(box(600, 300, 40, 40))])
    const { size, row, height } = await seen(await paint(deck, { zoom: deck.layers[0]! }))
    expect(size).toEqual([1280, 1280])
    const middle = row(height / 2)
    const dark = middle.filter((grey) => grey < 40).length
    expect(dark / 1280).toBeGreaterThan(0.75)
    expect(dark / 1280).toBeLessThan(0.95)
    expect(middle.filter((grey) => grey >= 40 && grey < 215).length).toBeLessThan(8)
  })

  it("holds every corner of a rotated layer inside a rotated group", async () => {
    const deck = deckOf([
      { type: "frame", props: { box: box(500, 300, 300, 200, 30) }, children: [shape(box(100, 50, 120, 60, 25))] },
    ])
    const layer = deck.layers.at(-1)!
    const { row, height, width, grey } = await seen(await paint(deck, { zoom: layer }))
    expect(Math.max(width, height)).toBe(1280)
    const edges = [
      ...row(0),
      ...row(height - 1),
      ...Array.from({ length: height }, (_, y) => [grey(0, y), grey(width - 1, y)]).flat(),
    ]
    expect(Math.min(...edges)).toBeGreaterThan(200)
    expect(grey(width / 2, height / 2)).toBeLessThan(40)
    const inked = Array.from({ length: height }, (_, y) => row(y).some((each) => each < 40)).filter(Boolean).length
    expect(inked / height).toBeGreaterThan(0.75)
  })

  it("shows exactly the area asked, clamped to the slide, with its long side at the width", async () => {
    const deck = deckOf([shape(box(0, 0, 50, 1080)), shape(box(150, 0, 50, 1080))])
    const inside = await seen(await paint(deck, { zoom: { x: 100, y: 200, w: 100, h: 50 } }, 640))
    expect(inside.size).toEqual([640, 320])
    expect([inside.grey(310, 100), inside.grey(330, 100)].map((grey) => grey < 128)).toEqual([false, true])
    const clamped = await seen(await paint(deck, { zoom: { x: -100, y: -100, w: 200, h: 300 } }, 640))
    expect(clamped.size).toEqual([320, 640])
    expect([clamped.grey(150, 300), clamped.grey(170, 300)].map((grey) => grey < 128)).toEqual([true, false])
  })

  it("widens a strip too thin to read, keeping it in the middle and on the slide", async () => {
    const deck = deckOf([shape(box(0, 500, 1920, 10))])
    const { size, grey } = await seen(await paint(deck, { zoom: { x: 0, y: 500, w: 1920, h: 10 } }))
    expect(size).toEqual([1280, 160])
    expect([20, 80, 140].map((y) => grey(640, y) < 128)).toEqual([false, true, false])
    expect((await seen(await paint(deck, { zoom: { x: 0, y: 1079, w: 1920, h: 1 } }))).size).toEqual([1280, 160])
  })

  it("enlarges a part of a small banner and of a long page alike", async () => {
    const banner = deckOf([shape(box(20, 10, 30, 30))], { w: 320, h: 50 })
    expect((await seen(await paint(banner, { zoom: banner.layers[0]! }))).size).toEqual([1280, 1280])
    const page = deckOf([shape(box(200, 5200, 300, 300))], { w: 1440, h: 6000 })
    const { size, grey } = await seen(await paint(page, { zoom: page.layers[0]! }))
    expect(size).toEqual([1280, 1280])
    expect([grey(640, 640) < 40, grey(20, 20) > 200]).toEqual([true, true])
  })

  const line = (arrow: string, weight: number, words?: string) =>
    ({
      type: "shape",
      props: {
        box: box(600, 300, 100, 0),
        geometry: {
          kind: "line",
          start: { x: 600, y: 300 },
          end: { x: 700, y: 300 },
          route: "straight",
          arrows: [arrow, arrow],
        },
        strokes: [solid("text")],
        stroke: { weight, align: "center", dash: "solid" },
        ...(words === undefined ? {} : { text: doom.textFromMarkdown(words, "body") }),
      },
    }) as doom.TreeNode
  const outlined = (rotation: number) =>
    ({
      type: "shape",
      props: {
        box: box(600, 300, 40, 40, rotation),
        geometry: { kind: "rect" },
        fills: [],
        strokes: [solid("text")],
        stroke: { weight: 30, align: "outside", dash: "solid" },
      },
    }) as doom.TreeNode
  const shadowed = (x: number, y: number, blur: number, spread: number) =>
    ({
      type: "shape",
      props: {
        box: box(600, 300, 40, 40),
        geometry: { kind: "rect" },
        fills: [solid("text")],
        effects: [{ kind: "dropShadow", color: { var: "text" }, x, y, blur, spread }],
      },
    }) as doom.TreeNode

  const blurred = (node: doom.TreeNode) =>
    ({ ...node, props: { ...node.props, effects: [{ kind: "layerBlur", radius: 20 }] } }) as doom.TreeNode
  const holding = (child: doom.TreeNode): doom.TreeNode => ({
    type: "frame",
    props: { box: box(600, 300, 40, 40) },
    children: [{ ...child, props: { ...child.props, box: box(0, 0, 40, 40) } } as doom.TreeNode],
  })

  const pointed = (name: string, align: "center" | "outside") =>
    ({
      type: "shape",
      props: {
        box: box(600, 300, 80, 80),
        geometry: { kind: "preset", name },
        fills: [solid("text")],
        strokes: [solid("text")],
        stroke: { weight: 8, align, dash: "solid" },
      },
    }) as doom.TreeNode
  const flipped = (node: doom.TreeNode) =>
    ({
      ...node,
      props: { ...node.props, box: { ...box(600, 300, 40, 40), flipH: true, flipV: true } },
    }) as doom.TreeNode
  const formed = (geometry: object, props: object) =>
    ({ type: "shape", props: { box: box(600, 300, 80, 80), geometry, ...props } }) as doom.TreeNode
  const twice = [0, 1].map(() => ({ kind: "dropShadow", color: { var: "text" }, x: 50, y: 40, blur: 0, spread: 0 }))
  const masked: doom.TreeNode = {
    type: "frame",
    props: { box: box(600, 300, 40, 40) },
    children: [
      { ...shape(box(-30, -20, 120, 90)), props: { ...shape(box(-30, -20, 120, 90)).props, mask: true } },
      shape(box(-100, -100, 300, 300)),
    ] as doom.TreeNode[],
  }

  it.each([
    ["an arrow of weight 3", line("arrow", 3)],
    ["a line with round ends of weight 12", line("circle", 12)],
    ["a line with filled heads of weight 12", line("triangle", 12)],
    ["a line with crow's feet of weight 12", line("one-or-many", 12)],
    ["a line with a label", line("none", 2, "Label")],
    ["a 30 px outside stroke", outlined(0)],
    ["a turned 30 px outside stroke", outlined(45)],
    ["a hard shadow far to one side", shadowed(60, -50, 0, 20)],
    ["a soft shadow", shadowed(0, 30, 40, 0)],
    ["a blurred layer", blurred(shape(box(600, 300, 40, 40)))],
    ["a group whose child has an outside stroke", holding(outlined(0))],
    ["a group whose child is blurred", holding(blurred(shape(box(0, 0, 40, 40))))],
    ["a flipped layer with a shadow to one side", flipped(shadowed(30, 30, 0, 0))],
    ["a star with a centered stroke", pointed("star5", "center")],
    ["a star with an outside stroke", pointed("star5", "outside")],
    ["a triangle with an outside stroke", pointed("triangle", "outside")],
    ["a frame whose mask is larger than it", masked],
    [
      "a callout whose tail leaves its box",
      formed({ kind: "preset", name: "wedgeRectCallout" }, { fills: [solid("text")] }),
    ],
    [
      "a stroked path that leaves its box",
      formed(
        { kind: "path", d: "M-0.5 -0.4L1.5 0.5L0 1.4Z" },
        { fills: [], strokes: [solid("text")], stroke: { weight: 8, align: "center", dash: "solid" } },
      ),
    ],
    ["a star with two shadows", formed({ kind: "preset", name: "star5" }, { fills: [solid("text")], effects: twice })],
    ["a short line with heavy crow's feet", line("one-or-many", 30)],
    [
      "words that run past their box",
      formed(
        { kind: "rect" },
        { text: { ...doom.textFromMarkdown("Incomprehensibilities", "title"), resize: "fixed", wrap: "none" } },
      ),
    ],
    ["a blurred group", blurred(holding(shape(box(0, 0, 40, 40))))],
  ])("holds all of %s, with clear paper on every side", async (_, node) => {
    const deck = deckOf([node])
    const { row, height, width, grey } = await seen(await paint(deck, { zoom: deck.layers[0]! }))
    const edges = [
      ...row(0),
      ...row(height - 1),
      ...Array.from({ length: height }, (_, y) => [grey(0, y), grey(width - 1, y)]).flat(),
    ]
    expect(Math.min(...edges)).toBeGreaterThan(235)
    expect(Math.min(...Array.from({ length: height }, (_, y) => Math.min(...row(y))))).toBeLessThan(60)
  })

  it("fits a frame that clips to the frame, not to what it cuts off", async () => {
    const frame = holding(outlined(0))
    const deck = deckOf([{ ...frame, props: { ...frame.props, clip: true, fills: [solid("text")] } } as doom.TreeNode])
    const { row, height, width } = await seen(await paint(deck, { zoom: deck.layers[0]! }))
    expect(row(height / 2).filter((grey) => grey < 40).length / width).toBeGreaterThan(0.75)
  })

  it("sends an agent to a smaller width only when the picture has too many bytes", async () => {
    const heavy = new ServerPictures({ ...pictureLimits, ms: 1 })
    const { fold, slide } = deckOf([shape(box(0, 0, 50, 50))])
    const request = {
      account: "one@example.com",
      key: "late",
      fold,
      slide,
      sources: { fonts, asset: async () => undefined },
    }
    const shot = await heavy.paint({ ...request, view: { grid: true } })
    await heavy.close()
    expect(shot).toMatchObject({
      failure: "refused",
      note: expect.stringMatching(/too heavy for the server to paint \(painting took over 0\.001 s\)/),
    })
    expect(shot).not.toMatchObject({ note: expect.stringContaining("smaller width") })
    const large = new ServerPictures(pictureLimits, new URL("./testing/large-picture-child.ts", import.meta.url))
    const made = await large.paint({ ...request, view: { grid: true } })
    await large.close()
    expect(made).toEqual({
      failure: "refused",
      viewOnly: true,
      note: `No screenshot of ${slide}: the picture is too detailed for the size limit. Ask for a smaller width.`,
    })
  })

  it("keeps a hairline as thin as it is", async () => {
    const line = {
      ...shape(box(100, 100, 400, 200)),
      props: {
        box: box(100, 100, 40, 40),
        geometry: { kind: "rect" },
        fills: [],
        strokes: [solid("text")],
        stroke: { weight: 0.5, align: "center", dash: "solid" },
      },
    } as doom.TreeNode
    const { row, height } = await seen(await paint(deckOf([line]), { zoom: { x: 90, y: 90, w: 60, h: 60 } }))
    const inked = row(height / 2).filter((grey) => grey < 128).length
    expect(inked).toBeGreaterThanOrEqual(18)
    expect(inked).toBeLessThanOrEqual(26)
  })

  it("says so when no part of the layer shows on the slide", async () => {
    const deck = deckOf([shape(box(2400, 300, 40, 40))])
    expect(await paint(deck, { zoom: deck.layers[0]! })).toEqual({
      failure: "refused",
      viewOnly: true,
      note: `No screenshot of ${deck.layers[0]!}: no part of it shows on the slide. Use get for its box, or take the whole slide.`,
    })
  })
})

describe("a grid over a screenshot", () => {
  it.each([
    ["light", "background"],
    ["dark", "text"],
  ] as const)("rules a %s slide at every 250 px, and leaves the picture between the lines alone", async (_, color) => {
    const deck = deckOf([shape(box(0, 0, 1920, 1080), color)])
    const [bare, ruled] = [await seen(await paint(deck)), await seen(await paint(deck, { grid: true }))]
    expect(ruled.size).toEqual(bare.size)
    const apart = (x: number) =>
      Math.max(...[-1, 0, 1].map((off) => Math.abs(ruled.grey(x + off, 600) - bare.grey(x + off, 600))))
    for (let line = 250; line < 1920; line += 250) {
      expect(apart((line * 1280) / 1920)).toBeGreaterThan(40)
      expect(apart(((line - 125) * 1280) / 1920)).toBeLessThan(8)
    }
  })

  it("rules a small banner further apart, so its numbers never touch", async () => {
    const deck = deckOf([shape(box(0, 0, 300, 250), "background")], { w: 300, h: 250 })
    const { grey } = await seen(await paint(deck, { grid: true }, 300))
    const ruled = Array.from({ length: 260 }, (_, x) => x + 30).filter(
      (x) => grey(x, 130) < 215 && grey(x - 1, 130) > 215,
    )
    expect(ruled).toHaveLength(5)
    const plates = Array.from({ length: 270 }, (_, x) => x + 30).filter((x) => grey(x, 1) > 200)
    expect(plates.length).toBeGreaterThan(80)
  })

  it("rules a zoomed area in slide pixels", async () => {
    const deck = deckOf([shape(box(0, 0, 1920, 1080), "background")])
    const { grey } = await seen(await paint(deck, { zoom: { x: 603, y: 300, w: 80, h: 80 }, grid: true }))
    for (const line of [610, 620, 650, 680])
      expect(Math.min(...[-1, 0, 1].map((off) => grey(((line - 603) * 1280) / 80 + off, 700)))).toBeLessThan(215)
    expect(grey(((615 - 603) * 1280) / 80, 700)).toBeGreaterThan(245)
  })
})

describe("a font that could not be read once", () => {
  it("is asked for again by the next picture", async () => {
    const words = (x: number, text: string): doom.TreeNode => ({
      type: "shape",
      props: { box: box(x, 100, 900, 200), text: doom.textFromMarkdown(text, "body") },
    })
    const deck = deckOf([words(100, "Hello"), words(3000, "off")])
    const own = new ServerPictures()
    let broken = false
    const flaky = {
      family: (name: string) => fonts.family(name),
      file: async (name: string, file: string) => {
        if (broken) throw new Error("storage")
        return fonts.file(name, file)
      },
    }
    const shot = (key: string, view?: ScreenshotView) =>
      own.paint({
        account: "one@example.com",
        key,
        fold: deck.fold,
        slide: deck.slide,
        ...(view === undefined ? {} : { view }),
        sources: { fonts: flaky, asset: async () => undefined },
      })
    try {
      expect(await shot("outside", { zoom: deck.layers[1]! })).not.toEqual(expect.any(String))
      broken = true
      expect(await shot("broken")).not.toEqual(expect.any(String))
      broken = false
      expect(await shot("mended")).toEqual(expect.any(String))
    } finally {
      await own.close()
    }
  }, 60_000)
})
