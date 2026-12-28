import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { describe, expect, it } from "vitest"
import type { PanelControl, PanelModel } from "@/design/panel"
import { caretText } from "../text/index"
import { textFormatOf } from "./design-changes"
import { nodeModel } from "./design-model"

const box = { x: 40, y: 40, w: 400, h: 120, rotation: 0, flipH: false, flipV: false }
const baseText: doom.Text = {
  chars: "Key point\nSecond",
  spans: [],
  paras: [{}, {}],
  style: "body",
  resize: "fixed",
  alignV: "top",
}

const built = doom.doomFromTree({
  theme: testTheme,
  slides: [
    {
      children: [
        { type: "shape", name: "words", props: { box, text: baseText } },
        {
          type: "shape",
          name: "card",
          props: { box, fills: [{ kind: "solid", color: { var: "background2" } }], text: baseText },
        },
      ],
    },
  ],
})
const id = built.ids.words!
const cardId = built.ids.card!

function controlOf(model: PanelModel, trait: string, field: string): PanelControl {
  const found = model.sections
    .flatMap((section) => section.strips.flat())
    .find((control) => control.trait === trait && control.field === field)
  if (found === undefined) throw new Error(`missing ${trait}.${field}`)
  return found
}

describe("inline text Design Panel model and format mapping", () => {
  it("maps all 11 text controls (including both textFill.value and text.fill) to TextFormat", () => {
    const textModel = nodeModel({ view: built.doom, id, theme: testTheme, slides: built.slides })
    const cardModel = nodeModel({ view: built.doom, id: cardId, theme: testTheme, slides: built.slides })
    const red = { solid: { var: "accent1" } }

    expect(textFormatOf(controlOf(textModel, "text", "bold"), true)).toEqual({ kind: "mark", mark: "bold", on: true })
    expect(textFormatOf(controlOf(textModel, "text", "italic"), true)).toEqual({
      kind: "mark",
      mark: "italic",
      on: true,
    })
    expect(textFormatOf(controlOf(textModel, "text", "underline"), true)).toEqual({
      kind: "mark",
      mark: "underline",
      on: true,
    })
    expect(textFormatOf(controlOf(textModel, "text", "strike"), true)).toEqual({
      kind: "mark",
      mark: "strike",
      on: true,
    })
    expect(textFormatOf(controlOf(textModel, "text", "size"), 4800)).toEqual({ kind: "size", size: 48 })
    expect(textFormatOf(controlOf(textModel, "text", "weight"), "SemiBold Italic")).toEqual({
      kind: "weight",
      weight: 600,
      italic: true,
    })
    expect(textFormatOf(controlOf(textModel, "text", "style"), "heading")).toEqual({ kind: "style", style: "heading" })
    expect(textFormatOf(controlOf(textModel, "textFill", "value"), red)).toEqual({
      kind: "color",
      color: { var: "accent1" },
    })
    expect(textFormatOf(controlOf(cardModel, "text", "fill"), red)).toEqual({
      kind: "color",
      color: { var: "accent1" },
    })
    expect(textFormatOf(controlOf(textModel, "text", "align"), "center")).toEqual({ kind: "align", align: "center" })
    expect(textFormatOf(controlOf(textModel, "text", "alignV"), "bottom")).toEqual({ kind: "alignV", alignV: "bottom" })
    expect(textFormatOf(controlOf(textModel, "text", "list"), "bullets")).toEqual({ kind: "list", list: "bullets" })
  })

  it("reflects live selection, mixed spans, collapsed caret pending marks, multi-paragraph align/list, and links", () => {
    const draft: doom.Text = {
      chars: "Key point\nSecond",
      spans: [{ end: 3, bold: true, color: { var: "accent1" }, size: 48, link: "https://example.com" }, { end: 16 }],
      paras: [{ align: "left" }, { align: "right", list: "bullet" }],
      style: "body",
      resize: "fixed",
      alignV: "center",
    }

    const onKey = nodeModel({
      view: built.doom,
      id,
      theme: testTheme,
      slides: built.slides,
      caret: caretText(id, draft, 0, 3, null),
    })
    expect(controlOf(onKey, "text", "bold").value).toBe(true)
    expect(controlOf(onKey, "text", "bold").mixed).toBe(false)
    expect(controlOf(onKey, "text", "size").value).toBe(4800)
    expect(controlOf(onKey, "textFill", "value").value).toEqual({ solid: { var: "accent1" } })
    expect(controlOf(onKey, "text", "align").value).toBe("left")
    expect(controlOf(onKey, "text", "alignV").value).toBe("center")
    expect(controlOf(onKey, "text", "list").value).toBe("none")
    expect(controlOf(onKey, "link", "target").value).toEqual({ kind: "url", url: "https://example.com" })

    const mixed = nodeModel({
      view: built.doom,
      id,
      theme: testTheme,
      slides: built.slides,
      caret: caretText(id, draft, 0, 9, null),
    })
    expect(controlOf(mixed, "text", "bold").mixed).toBe(true)
    expect(controlOf(mixed, "text", "size").mixed).toBe(true)
    expect(controlOf(mixed, "textFill", "value").mixed).toBe(true)
    expect(controlOf(mixed, "link", "target").mixed).toBe(true)

    const secondPara = nodeModel({
      view: built.doom,
      id,
      theme: testTheme,
      slides: built.slides,
      caret: caretText(id, draft, 12, 12, { italic: true, color: { var: "accent2" } }),
    })
    expect(controlOf(secondPara, "text", "italic").value).toBe(true)
    expect(controlOf(secondPara, "textFill", "value").value).toEqual({ solid: { var: "accent2" } })
    expect(controlOf(secondPara, "text", "align").value).toBe("right")
    expect(controlOf(secondPara, "text", "list").value).toBe("bullets")
  })
})
