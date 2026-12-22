import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { IconArt } from "./icon-art.js"
import { iconNodes, loadIcon } from "./icon-nodes.js"
import { iconSvg } from "./icon-svg.js"

const solid = (opacity: number): doom.Paint => ({ kind: "solid", color: { var: "accent1" }, opacity })

const shapes = [
  { name: "lucide/trending-up", strokes: [solid(1)] },
  { name: "lucide/rocket", strokes: [solid(0.4)] },
  { name: "lucide/rocket", strokes: [] },
  { name: "aws/lambda", strokes: [] },
  { name: "aws/lambda", strokes: [solid(0.5)] },
  { name: "lucide/no-such-icon", strokes: [solid(1)] },
]

const alike = (markup: string): string =>
  markup
    .replace(' xmlns="http://www.w3.org/2000/svg"', "")
    .replace(/ style="[^"]*"/, "")
    .replace(/(id="|url\(#|href="#)_\w+?_-/g, "$1")

it("writes an icon as the same drawing the canvas paints, and none where the canvas paints none", async () => {
  const made = doom.doomFromTree({
    theme: testTheme,
    slides: [
      {
        children: shapes.map(({ name, strokes }) => ({
          type: "shape",
          props: {
            box: { x: 0, y: 0, w: 120, h: 80, rotation: 0, flipH: false, flipV: false },
            geometry: { kind: "icon", name },
            strokes,
            stroke: { weight: 3, align: "center", dash: "solid" },
          },
        })),
      },
    ],
  })
  const nodes = doom.resolveSlide(made.doom, made.slides[0]!, doom.measureWith({})) ?? []
  await Promise.all(shapes.map(({ name }) => loadIcon(name)))
  const written = await Promise.all(nodes.map((node) => iconSvg(node)))
  const painted = nodes.map((node, at) => {
    const artwork = iconNodes(shapes[at]!.name) ?? null
    return artwork === null ? "" : renderToStaticMarkup(createElement(IconArt, { node, artwork }))
  })
  expect(written.map((svg) => (svg === null ? "" : alike(svg)))).toEqual(painted.map(alike))
  expect(written.map((svg) => svg !== null)).toEqual([true, true, false, true, true, false])
})
