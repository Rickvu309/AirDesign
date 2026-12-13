import * as doom from "@airdesign/doom"
import { strFromU8, unzipSync } from "fflate"
import { describe, expect, it } from "vitest"
import { writePptx, type PptxDeck } from "@/export/pptx-package"
import { assetKey, iconKey, type Picture } from "@/export/pptx-slide"
import { pictureDeck } from "@/samples/sample-slides"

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
