import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { NodeArt } from "./node-art.js"
import type { AssetUrl } from "./node-fills.js"

function painted(assetUrl: AssetUrl): string {
  const props = {
    box: { x: 0, y: 0, w: 800, h: 600, rotation: 0, flipH: false, flipV: false },
    fills: [{ kind: "image", asset: "a", fit: "fill" }],
  }
  const photo: doom.TreeNode = { type: "shape", name: "photo", props: props as never }
  const grown = doom.doomFromTree({ theme: testTheme, slides: [{ children: [photo] }] })
  const [node] = doom.resolveSlide(grown.doom, grown.slides[0]!, doom.measureWith({}))
  return renderToStaticMarkup(createElement(NodeArt, { node: node!, assetUrl, waiting: "Uploading" }))
}

it("says a picture is on its way only while it has no copy for its size either", () => {
  const waiting = painted(() => undefined)
  const small = painted((_asset, shown) => (shown === undefined ? undefined : "blob:small"))
  expect(waiting).toContain("Uploading")
  expect(small).toContain("blob:small")
  expect(small).not.toContain("Uploading")
  expect(small).not.toContain("var(--line)")
})
