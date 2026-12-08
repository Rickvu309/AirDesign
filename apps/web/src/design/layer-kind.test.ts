import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { wordOf } from "./layer-kind"

const box = { x: 0, y: 0, w: 300, h: 200, rotation: 0, flipH: false, flipV: false }
const words = (chars: string): doom.Text => ({
  chars,
  spans: [],
  paras: [{}],
  style: "body",
  resize: "fixed",
  alignV: "top",
})
const photo = { kind: "image", asset: "b".repeat(64), fit: "fill" } as const
const blue = { kind: "solid", color: { var: "accent1" } } as const

const layers: readonly doom.TreeNode[] = [
  { type: "shape", name: "caption", props: { box, text: words("Over a photo"), fills: [photo] } },
  {
    type: "shape",
    name: "arrow",
    props: { box, geometry: { kind: "path", d: "M0 0 L100 0 L50 80 Z" }, fills: [blue] },
  },
  { type: "shape", name: "quiet", props: { box, text: words("Quiet"), fills: [{ ...blue, visible: false }] } },
  { type: "shape", name: "round", props: { box, geometry: { kind: "ellipse" }, text: words("Round") } },
  { type: "shape", name: "veiled", props: { box, fills: [{ ...photo, visible: false }] } },
]

describe("the word the design panel names a layer with", () => {
  it("is the word an agent reads, so a person and an agent call a layer the same", () => {
    const { doom: view, ids } = doom.doomFromTree({ theme: testTheme, slides: [{ children: layers }] })
    const names = ["caption", "arrow", "quiet", "round", "veiled"]
    const kinds = names.map((name) => wordOf(view, ids[name]!))
    expect(kinds).toEqual(["picture", "path", "shape", "text", "picture"])
    expect(names.map((name) => doom.layerKind(view.nodes.get(ids[name]!)!))).toEqual(kinds)
  })
})
