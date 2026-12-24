import * as doom from "@airdesign/doom"
import { strFromU8, unzipSync } from "fflate"
import { describe, expect, it } from "vitest"
import { writePptx, type PptxDeck } from "./pptx-package.js"
import { assetKey, iconKey, type Picture } from "./pptx-slide.js"
import { pictureDeck } from "./testing/picture-deck.js"

const pixel = Uint8Array.from(
  atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="),
  (char) => char.charCodeAt(0),
)
const landscape: Picture = { bytes: pixel, type: "png", w: 1200, h: 800 }
const icon: Picture = { bytes: pixel, type: "png", w: 48, h: 48, svg: new TextEncoder().encode("<svg/>") }

function deckOf(view: doom.Doom): PptxDeck {
  const measure = doom.measureWith({})
  const pictures = new Map<string, Picture>()
  const painted = doom.slidesOf(view).map(({ id }) => {
    const nodes = doom.resolveSlide(view, id, measure)
    const walk = (node: doom.Resolved): void => {
      for (const paint of node.fills) if (paint.kind === "image") pictures.set(assetKey(paint.asset), landscape)
      if (node.geometry?.kind === "icon") pictures.set(iconKey(node.id), icon)
      node.children.forEach(walk)
    }
    nodes.forEach(walk)
    return { id, nodes, background: doom.slideBackground(view, id) }
  })
  return { view, slides: painted, pictures }
}

function edited(writes: readonly doom.Write[]): doom.Doom {
  const view = doom.applyEdit(pictureDeck.doom, {
    once: "test",
    author: { kind: "person", id: "test" },
    writes,
    rev: doom.rev(pictureDeck.doom.rev + 1),
  })
  if ("refused" in view) throw new Error(JSON.stringify(view))
  return view
}

function opened(deck: PptxDeck): Readonly<Record<string, string>> {
  const files = unzipSync(writePptx(deck))
  return Object.fromEntries(
    Object.entries(files).map(([path, bytes]) => [
      path,
      /\.(xml|rels)$/.test(path) ? strFromU8(bytes) : `${bytes.length}`,
    ]),
  )
}

function wellFormed(xml: string): boolean {
  const open: string[] = []
  for (const [, close, name, self] of xml.replace(/<\?[^?]*\?>/g, "").matchAll(/<(\/?)([\w:]+)[^>]*?(\/?)>/g)) {
    if (self === "/") continue
    if (close === "") open.push(name!)
    else if (open.pop() !== name) return false
  }
  return open.length === 0
}

const notes = (chars: string): doom.Text => ({
  chars,
  spans: [],
  paras: chars.split("\n").map(() => ({})),
  style: "body",
  resize: "fixed",
  alignV: "top",
})

const slideTexts = (xml: string) => [...xml.matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((found) => found[1]).join("")

describe("writePptx", () => {
  const [, , third, , , , last] = pictureDeck.slides
  const row = doom.propOf(pictureDeck.doom.nodes.get(pictureDeck.slides[0]!), "parent")!.id
  const deck = doom.propOf(pictureDeck.doom.nodes.get(row), "parent")!.id
  const files = opened(
    deckOf(
      edited([
        { node: deck, prop: "name", value: "Annual <strategy> & review" },
        { node: third!, prop: "notes", value: notes("Lead with revenue.\nThen margin.") },
        { node: last!, prop: "skipped", value: true },
        { node: last!, prop: "transition", value: { kind: "fade", ms: 300 } },
      ]),
    ),
  )

  it("writes every part well formed and every relationship to a part that exists", () => {
    for (const [path, body] of Object.entries(files))
      if (/\.(xml|rels)$/.test(path)) expect(wellFormed(body), path).toBe(true)
    for (const [path, body] of Object.entries(files).filter(([name]) => name.endsWith(".rels"))) {
      const base = path.replace(/_rels\/[^/]+$/, "")
      for (const [, target, external] of body.matchAll(/Target="([^"]+)"( TargetMode="External")?/g)) {
        if (external !== undefined) continue
        const parts = `${base}${target}`.split("/")
        const resolved: string[] = []
        for (const part of parts)
          if (part === "..") resolved.pop()
          else if (part !== "" && part !== ".") resolved.push(part)
        expect(files[resolved.join("/")], `${path} -> ${target}`).toBeDefined()
      }
    }
  })

  it("keeps one slide per Doom slide, with the deck's words as editable text", () => {
    const presentation = files["ppt/presentation.xml"]!
    expect(presentation.match(/<p:sldId /g)).toHaveLength(pictureDeck.slides.length)
    expect(files["docProps/core.xml"]).toContain("Annual &lt;strategy&gt; &amp; review")
    const title = slideTexts(files["ppt/slides/slide1.xml"]!)
    expect(title.length).toBeGreaterThan(0)
    expect(files["ppt/slides/slide2.xml"]).toContain("<p:pic>")
    expect(files["ppt/slides/slide7.xml"]).toContain("asvg:svgBlip")
  })

  it("gives every shape on a slide its own id", () => {
    for (const [path, body] of Object.entries(files).filter(([name]) => /^ppt\/slides\/slide\d+\.xml$/.test(name))) {
      const ids = [...body.matchAll(/<p:cNvPr id="(\d+)"/g)].map((found) => found[1])
      expect(new Set(ids).size, path).toBe(ids.length)
    }
  })

  it("carries notes, skipped slides and transitions", () => {
    expect(slideTexts(files["ppt/notesSlides/notesSlide3.xml"]!)).toBe("Lead with revenue.Then margin.")
    expect(files["ppt/slides/_rels/slide3.xml.rels"]).toContain("notesSlide3.xml")
    expect(files["ppt/slides/slide7.xml"]).toContain(`show="0"`)
    expect(files["ppt/slides/slide7.xml"]).toContain(`<p:transition spd="fast"><p:fade/></p:transition>`)
    expect(files["ppt/notesSlides/notesSlide1.xml"]).toBeUndefined()
  })

  it("names the deck's colors and fonts in the PowerPoint theme", () => {
    const { theme } = doom.deckOf(pictureDeck.doom)
    const part = files["ppt/theme/theme1.xml"]!
    expect(part).toContain(`<a:accent1><a:srgbClr val="${theme.colors.accent1.slice(1).toUpperCase()}"/></a:accent1>`)
    expect(part).toContain(`<a:latin typeface="${theme.fonts.heading}"/>`)
  })
})

describe("writePptx text placement", () => {
  const box = (x: number, flipV: boolean) => ({ x, y: 100, w: 200, h: 200, rotation: 0, flipH: false, flipV })
  const label = (chars: string): doom.Text => ({ ...notes(chars), paras: [{ align: "center" }] })
  const { theme } = doom.deckOf(pictureDeck.doom)
  const grown = doom.doomFromTree({
    theme,
    slides: [
      {
        children: [
          {
            type: "shape",
            name: "badge",
            props: {
              box: box(100, false),
              geometry: { kind: "ellipse" },
              fills: [{ kind: "solid", color: { var: "accent1" } }],
              text: label("1"),
            },
          },
          {
            type: "shape",
            name: "flipped",
            props: {
              box: box(400, true),
              geometry: { kind: "preset", name: "wedgeRectCallout" },
              fills: [{ kind: "solid", color: { var: "accent2" } }],
              text: label("Note"),
            },
          },
        ],
      },
    ],
  })
  const slide = opened(deckOf(grown.doom))["ppt/slides/slide1.xml"]!
  const shapes = slide.split("<p:sp>").slice(1)

  it("leaves text in an ellipse to PowerPoint's own text area instead of indenting it a second time", () => {
    const badge = shapes.find((shape) => shape.includes(`name="badge"`))!
    expect(badge).toContain("<a:t>1</a:t>")
    expect(badge).not.toContain("marL=")
  })

  it("keeps the words of a vertically flipped shape upright in a box of their own", () => {
    const flipped = shapes.filter((shape) => shape.includes(`name="flipped"`))
    expect(flipped).toHaveLength(2)
    expect(flipped[0]).toContain(`flipV="1"`)
    expect(flipped[0]).not.toContain("<a:t>")
    expect(flipped[1]).not.toContain("flipV")
    expect(flipped[1]).toContain("<a:t>Note</a:t>")
  })
})

describe("writePptx ink", () => {
  const { theme } = doom.deckOf(pictureDeck.doom)
  const inked = doom.doomFromTree({
    theme,
    slides: [
      {
        children: [
          {
            type: "shape",
            name: "zigzag",
            props: {
              box: { x: 100, y: 100, w: 200, h: 120, rotation: 0, flipH: false, flipV: false },
              geometry: { kind: "path", d: "M0 0L.1 1L.2 0L.3 1L.4 0" },
              fills: [],
              strokes: [{ kind: "solid", color: { var: "text" } }],
              stroke: { weight: 6, align: "center", dash: "solid" },
            },
          },
        ],
      },
    ],
  })
  const slide = opened(deckOf(inked.doom))["ppt/slides/slide1.xml"]!

  it("ends and bends drawn paths round, as the canvas paints them", () => {
    const zigzag = slide.split("<p:sp>").find((shape) => shape.includes(`name="zigzag"`))!
    expect(zigzag).toMatch(/<a:ln w="\d+" cap="rnd">/)
    expect(zigzag).toContain("<a:round/>")
    expect(zigzag).not.toContain("<a:miter")
  })
})

describe("writePptx smart move", () => {
  const move = { kind: "smartMove", ms: 1200 } as const
  const box = { x: 100, y: 100, w: 200, h: 200, rotation: 0, flipH: false, flipV: false }
  const red = { kind: "solid", color: { var: "accent1" } } as const
  const blue = { kind: "solid", color: { var: "accent2" } } as const
  const layer = (name: string, props: doom.TreeNode["props"] = {}): doom.TreeNode => ({
    type: "shape",
    name,
    props: { box, geometry: { kind: "rect" }, fills: [red], ...props },
  })
  const exported = (slides: readonly doom.TreeSlide[]) => {
    const files = opened(deckOf(doom.doomFromTree({ theme: doom.deckOf(pictureDeck.doom).theme, slides }).doom))
    return slides.map((_, at) => files[`ppt/slides/slide${at + 1}.xml`]!)
  }
  const namesOn = (xml: string) => [...xml.matchAll(/<p:cNvPr id="\d+" name="([^"]+)"/g)].map((found) => found[1])
  const namesOf = (slides: readonly doom.TreeSlide[]) => exported(slides).map(namesOn)

  it("gives a pair one !! name and leaves a layer without a partner alone", () => {
    expect(
      namesOf([
        { children: [layer("Revenue bar"), layer("Only before")] },
        { props: { transition: move }, children: [layer("Only after"), layer("Revenue bar")] },
      ]),
    ).toEqual([
      ["!!Revenue bar", "Only before"],
      ["Only after", "!!Revenue bar"],
    ])
  })

  it("keeps one name for an object through a chain of slides, whatever its place among namesakes", () => {
    expect(
      namesOf([
        { children: [layer("Item"), layer("Item")] },
        { props: { transition: move }, children: [layer("Item"), layer("Item"), layer("Item")] },
        { props: { transition: move }, children: [layer("Item"), layer("Item"), layer("Item")] },
      ]),
    ).toEqual([
      ["!!Item", "!!Item 2"],
      ["!!Item", "!!Item 2", "!!Item 3"],
      ["!!Item", "!!Item 2", "!!Item 3"],
    ])
  })

  it("never gives two objects one name when layers are already called what it would write", () => {
    const children = [layer("Item"), layer("Item"), layer("Item 2"), layer("!!Bar"), layer("Bar")]
    const names = namesOf([{ children: [...children, layer("!!Item")] }, { props: { transition: move }, children }])
    expect(names[1]).toEqual(["!!Item 2", "!!Item 3", "!!Item 2 2", "!!Bar", "!!Bar 2"])
    expect(names[0]).toEqual([...names[1]!, "!!Item"])
  })

  it("pairs across a skipped slide and leaves that slide's own layers alone", () => {
    expect(
      namesOf([
        { children: [layer("Card")] },
        { props: { skipped: true, transition: move }, children: [layer("Card")] },
        { props: { transition: move }, children: [layer("Card")] },
      ]),
    ).toEqual([["!!Card"], ["Card"], ["!!Card"]])
  })

  it("names only the slides a smart move joins", () => {
    expect(
      namesOf([
        { props: { transition: move }, children: [layer("Card")] },
        { props: { transition: { kind: "fade", ms: 400 } }, children: [layer("Card")] },
      ]),
    ).toEqual([["Card"], ["Card"]])
  })

  it("gives each shape of a layer drawn as several its own name, the same on both slides", () => {
    const bordered = {
      strokes: [blue],
      stroke: { weight: 2, align: "inside", dash: "solid", sides: { t: 2, r: 0, b: 4, l: 0 } },
    } as const
    const children: readonly doom.TreeNode[] = [
      layer("Card", { fills: [red, blue] }),
      layer("Card fill 1"),
      layer("Cell", bordered),
      { type: "frame", name: "Panel", props: { box, fills: [red, blue] }, children: [layer("Inside")] },
      layer("Flipped", { box: { ...box, flipV: true }, text: notes("Note") }),
      layer("Link", {
        geometry: {
          kind: "line",
          start: { x: 0, y: 0 },
          end: { x: 90, y: 60 },
          route: "straight",
          arrows: ["none", "one-or-many"],
        },
        fills: [],
        strokes: [blue],
        stroke: { weight: 2, align: "center", dash: "solid" },
      }),
    ]
    const [before, after] = namesOf([{ children }, { props: { transition: move }, children }])
    expect(after).toEqual(before)
    expect(new Set(before).size).toBe(before!.length)
    expect(before).toEqual([
      "!!Card fill 1",
      "!!Card",
      "!!Card fill 1 2",
      "!!Cell",
      "!!Cell body",
      "!!Cell top",
      "!!Cell bottom",
      "!!Panel",
      "!!Panel back fill 1",
      "!!Panel back",
      "Inside",
      "!!Flipped",
      "!!Flipped text",
      "!!Link",
      "!!Link heads",
    ])
  })

  it("carries the exact time beside the nearest of PowerPoint's three speeds", () => {
    const [, slide] = exported([{ children: [] }, { props: { transition: move }, children: [] }])
    expect(slide).toContain(
      `<p:transition xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" spd="slow" p14:dur="1200"><p159:morph option="byObject"/></p:transition>`,
    )
    expect(slide).toContain(`<mc:Fallback><p:transition spd="slow"><p:fade/></p:transition></mc:Fallback>`)
  })
})
