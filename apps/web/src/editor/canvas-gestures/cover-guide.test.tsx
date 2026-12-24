import * as doom from "@airdesign/doom"
import { type Format, productFormats, style } from "@airdesign/taste"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { geometryOf } from "@/editing/slide-geometry"
import { editorCopy } from "@/copy/editor-copy"
import { CanvasOverlay, type Preview } from "./canvas-overlay"

const { theme } = style("neutral")!
const scale = 0.5
const story = productFormats.page.find(({ safe }) => safe !== undefined)!
const { size } = story
const inTop = { x: 80, y: 100, w: 400, h: 100 }
const inBottom = { x: 80, y: size.h - 200, w: 400, h: 100 }
const between = { x: 80, y: story.safe!.top, w: 400, h: size.h - story.safe!.top - story.safe!.bottom }
const wholePage = { x: 0, y: 0, w: size.w, h: size.h }

function overlay({
  box = between,
  on = size,
  kind,
  drawn = false,
  covers = true,
  textBox = null,
}: {
  readonly box?: typeof inTop
  readonly on?: Format["size"]
  readonly kind?: Preview["kind"]
  readonly drawn?: boolean
  readonly covers?: boolean
  readonly textBox?: { left: number; top: number; right: number; bottom: number } | null
}) {
  const layer = {
    type: "shape" as const,
    props: {
      box: { ...box, rotation: 0, flipH: false, flipV: false },
      geometry: { kind: "preset" as const, name: "rect" as const },
    },
  }
  const { doom: view } = doom.doomFromTree({ theme, size: on, slides: [{ children: [layer] }] })
  const slide = doom.slidesOf(view)[0]!.id
  const { id } = doom.childrenOf(view, slide)[0]!
  const nodes = doom.resolveSlide(view, slide, doom.measureWith({}))
  const writes = [{ node: id, prop: "box", value: layer.props.box }] as readonly doom.Write[]
  const html = renderToStaticMarkup(
    <CanvasOverlay
      view={view}
      preview={kind === undefined ? null : { kind, writes, guides: [], label: null }}
      flight={null}
      geometry={geometryOf(nodes)}
      selected={drawn ? [] : [id]}
      hovered={null}
      marquee={textBox}
      drawingText={textBox !== null}
      covers={covers}
      editing={false}
      crop={null}
      cropUrl={undefined}
      scale={scale}
      size={on}
      finger={false}
    />,
  )
  const named = (name: string) => [...html.matchAll(new RegExp(`${name}="(\\w+)"`, "g"))].map(([, band]) => band)
  return {
    html,
    lines: named("data-cover-line"),
    washes: named("data-cover-wash"),
    words: html.split(editorCopy.coveredByApp).length - 1,
  }
}

it("leaves a story clear while its selected layer sits between the covered bands", () => {
  expect(overlay({})).toMatchObject({ lines: [], washes: [], words: 0 })
})

it.each(["move", "transform", "draw"] as const)("marks where both bands end during a %s", (kind) => {
  const { html, ...shown } = overlay({ kind })
  expect(shown).toEqual({ lines: ["top", "bottom"], washes: [], words: 0 })
  expect(html).toContain(`y1="${String(story.safe!.top * scale)}"`)
  expect(html).toContain(`y1="${String((size.h - story.safe!.bottom) * scale)}"`)
})

it.each([
  ["top", inTop],
  ["bottom", inBottom],
])("washes and names the %s band a moving layer reaches", (band, box) => {
  expect(overlay({ box, kind: "move" })).toMatchObject({ lines: ["top", "bottom"], washes: [band], words: 1 })
})

it("follows a shape or a text box being drawn, before anything is selected", () => {
  expect(overlay({ box: inTop, kind: "draw", drawn: true })).toMatchObject({ washes: ["top"], words: 1 })
  const textBox = { left: 80, top: 100, right: 480, bottom: 200 }
  expect(overlay({ drawn: true, textBox })).toMatchObject({ lines: ["top", "bottom"], washes: ["top"], words: 1 })
})

it("names the band a resting selected layer sits in, without tinting its colors", () => {
  expect(overlay({ box: inBottom })).toMatchObject({ lines: ["bottom"], washes: [], words: 1 })
})

it("lets a full page picture run under the app without a warning", () => {
  expect(overlay({ box: wholePage })).toMatchObject({ lines: [], washes: [], words: 0 })
})

it.each([
  ...productFormats.deck,
  ...productFormats.page.filter(({ safe }) => safe === undefined),
  { name: "a deck at a story's size", size: { ...size, product: "deck" as const } },
  { name: "a resized page", size: { ...size, h: size.h + 1 } },
])("adds nothing to $name", ({ size: on }) => {
  const box = { x: 80, y: 20, w: 400, h: 100 }
  expect(overlay({ box, on, kind: "move" }).html).toBe(overlay({ box, on, kind: "move", covers: false }).html)
})

it("adds nothing where the canvas is a card in Grid view", () => {
  expect(overlay({ box: inTop, kind: "move", covers: false })).toMatchObject({ lines: [], washes: [], words: 0 })
})
