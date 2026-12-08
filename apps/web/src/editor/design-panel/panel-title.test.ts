import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import { kindOf } from "@/design/layer-kind"
import { nodeModel } from "./design-model"
import { panelTitle } from "./panel-title"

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

describe("the design panel's title", () => {
  const { doom: view, ids } = doom.doomFromTree({ theme: testTheme, slides: [{ children: layers }] })
  const names = ["caption", "arrow", "quiet", "round", "veiled"]
  const model = (name: string) => nodeModel({ view, id: ids[name]!, theme: testTheme, slides: [] })

  it("says the word an agent reads for the layer", () => {
    expect(names.map((name) => panelTitle(model(name)))).toEqual(["Image", "Vector", "Rectangle", "Text", "Image"])
  })

  it("leaves which controls the panel shows to the layer's sections, as before", () => {
    expect(names.map((name) => model(name).kind)).toEqual(["shape", "shape", "text", "shape", "shape"])
    expect(names.map((name) => kindOf(view, ids[name]!))).toEqual(names.map((name) => model(name).kind))
  })
})
