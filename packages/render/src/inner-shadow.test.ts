import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { NodeArt } from "./node-art.js"
import { swatches } from "./testing/swatches-art.js"

it.each([
  ["rect", "0px 0px 0px 0px"],
  ["ellipse", "50%"],
])("paints the inner shadow of a filled %s above its fill, and its drop shadow around it", (kind, radius) => {
  const cast = { color: swatches.black, opacity: 0.3, x: 0, y: 8, blur: 20, spread: 2 }
  const props = {
    box: { x: 0, y: 0, w: 100, h: 100, rotation: 0, flipH: false, flipV: false },
    geometry: { kind },
    fills: [{ kind: "solid", color: swatches.white }],
    effects: [
      { kind: "dropShadow", ...cast },
      { kind: "innerShadow", ...cast },
    ],
  }
  const { doom: deck, slides } = doom.doomFromTree({
    theme: testTheme,
    slides: [{ children: [{ type: "shape", name: "card", props: props as never }] }],
  })
  const [node] = doom.resolveSlide(deck, slides[0]!, doom.measureWith({}))
  const html = renderToStaticMarkup(createElement(NodeArt, { node: node!, assetUrl: () => undefined }))
  const inner = html.indexOf(`border-radius:${radius};box-shadow:inset 0px 8px 20px 2px rgb(0 0 0 / 0.3)`)
  expect(inner).toBeGreaterThan(html.indexOf(`background:${swatches.white}`))
  expect(html).toContain("box-shadow:0px 8px 20px 2px rgb(0 0 0 / 0.3)")
})
