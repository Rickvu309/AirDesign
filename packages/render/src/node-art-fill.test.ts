import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"

import { NodeArt } from "./node-art.js"

const spot = (x: number, y: number, w: number, h: number) => ({
  x,
  y,
  w,
  h,
  rotation: 0,
  flipH: false,
  flipV: false,
})
const shape = (name: string, props: object): doom.TreeNode => ({ type: "shape", name, props: props as never })

function painted(nodes: readonly doom.TreeNode[]) {
  const grown = doom.doomFromTree({ theme: testTheme, slides: [{ children: nodes }] })
  const resolved = doom.resolveSlide(grown.doom, grown.slides[0]!, doom.measureWith({}))
  return renderToStaticMarkup(
    createElement(
      "div",
      null,
      resolved.map((node) => createElement(NodeArt, { key: node.id, node, assetUrl: () => undefined })),
    ),
  ).replaceAll("&quot;", '"')
}

describe("NodeArt fill", () => {
  it("joins a long evenodd path and punches its hole", () => {
    const html = painted([
      shape("ring", {
        box: spot(0, 0, 100, 100),
        geometry: {
          kind: "path",
          d: "M0 0L1 0L1 1L0 1Z",
          more: ["M0.25 0.25L0.75 0.25L0.75 0.75L0.25 0.75Z"],
          fillRule: "evenodd",
        },
        fills: [{ kind: "solid", color: { var: "accent1" } }],
      }),
    ])
    expect(html).toContain('fill-rule="evenodd"')
    expect(html).toContain('d="M0 0L100 0L100 100L0 100ZM25 25L75 25L75 75L25 75Z"')
  })
})
