import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { NodeArt } from "./node-art.js"
import { swatches } from "./testing/swatches-art.js"

const box = { x: 0, y: 0, w: 200, h: 100, rotation: 0, flipH: false, flipV: false }

function painted(props: object) {
  const layer: doom.TreeNode = { type: "shape", name: "Glow", props: { box, ...props } as never }
  const grown = doom.doomFromTree({ theme: testTheme, slides: [{ children: [layer] }] })
  const [node] = doom.resolveSlide(grown.doom, grown.slides[0]!, doom.measureWith({}))
  return renderToStaticMarkup(createElement(NodeArt, { node: node!, assetUrl: () => undefined }))
}

const fading = (look: object): object => ({
  kind: "gradient",
  shape: "linear",
  angle: 0,
  stops: [
    { at: 0, color: swatches.white },
    { at: 1, color: swatches.black, opacity: 0 },
  ],
  ...look,
})

it("fades a fill at the stop that is clear and leaves an opaque stop as its plain colour", () => {
  expect(painted({ fills: [fading({})] })).toContain(
    `linear-gradient(90deg, ${swatches.white} 0%, rgb(0 0 0 / 0) 100%)`,
  )
})

it("places a radial fill by its centre and radius, and keeps the middle without them", () => {
  const placed = fading({ shape: "radial", center: { x: 0.25, y: 0.5 }, radius: { x: 0.2, y: 0.4 } })
  expect(painted({ fills: [placed] })).toContain("radial-gradient(20% 40% at 25% 50%, ")
  expect(painted({ fills: [fading({ shape: "radial" })] })).toContain("radial-gradient(closest-side, ")
})

it("fades a stroke in the colour beside its clear stop, and places a radial stroke", () => {
  const stroke = { weight: 8, align: "center", dash: "solid" }
  const html = painted({
    strokes: [fading({ shape: "radial", center: { x: 0.25, y: 0.5 }, radius: { x: 0.2, y: 0.4 } })],
    stroke,
  })
  expect(html).toContain(`<stop offset="0" stop-color="${swatches.white}"></stop>`)
  expect(html).toContain(`<stop offset="1" stop-color="${swatches.white}" stop-opacity="0"></stop>`)
  expect(html).toContain('gradientTransform="translate(0.25 0.5) scale(0.4 0.8) translate(-0.5 -0.5)"')
})
