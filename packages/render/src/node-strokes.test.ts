import * as doom from "@airdesign/doom"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { describe, expect, it } from "vitest"
import { NodeArt } from "./node-art.js"
import { testTheme } from "@airdesign/doom/testing"

const spot = (x: number, y: number, w: number, h: number) => ({ x, y, w, h, rotation: 0, flipH: false, flipV: false })
const solid = (color: unknown) => ({ kind: "solid", color })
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

describe("a line's strokes", () => {
  it("paints a line's label, stops the stroke under it and keeps the arrowhead whole", () => {
    const line = (text?: string) =>
      shape("Sends", {
        box: spot(0, 0, 1, 1),
        strokes: [solid({ var: "accent1" })],
        stroke: { weight: 3, align: "center", dash: "solid" },
        geometry: {
          kind: "line",
          start: { x: 100, y: 50 },
          end: { x: 500, y: 50 },
          route: "straight",
          arrows: ["none", "triangle"],
        },
        ...(text === undefined ? {} : { text: { ...doom.textFromMarkdown(text, "body"), resize: "widthAndHeight" } }),
      })
    const plain = painted([line()])
    expect(plain).not.toContain("<mask")
    expect(plain).toMatch(/stroke-linecap="butt"[^>]+marker-end=/)
    const labelled = painted([line("Sends")])
    expect(labelled).toContain(">Sends</span>")
    const grown = doom.doomFromTree({ theme: testTheme, slides: [{ children: [line("Sends")] }] })
    const resolved = doom.resolveSlide(grown.doom, grown.slides[0]!, doom.measureWith({}))[0]!
    const plate = resolved.geometry?.kind === "line" ? resolved.geometry.label! : null
    expect(labelled).toContain(
      `<rect x="${String(plate!.x)}" y="${String(plate!.y)}" width="${String(plate!.w)}" height="${String(plate!.h)}" fill="black"></rect>`,
    )
    expect(labelled).toMatch(/<g mask="url\(#[^)]*-label\)"><path [^>]*stroke="#/)
    const paths = [...labelled.matchAll(/<path d="M[^"]*" fill="none"[^>]*>/g)].map(([tag]) => tag)
    expect(paths.filter((tag) => tag.includes('stroke="#'))).toEqual([expect.not.stringContaining("marker-end")])
    expect(paths.filter((tag) => tag.includes('stroke="none"'))).toEqual([expect.stringContaining("marker-end")])
  })
})
