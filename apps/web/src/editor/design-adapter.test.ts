import type { Desc } from "@/design/control-desc"
import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { panelOfMany, type PanelControl, type PanelModel } from "@/design/panel"
import { changeWrites, type ChangeContext } from "./design-panel/index"
import { kindOf } from "@/design/layer-kind"
import { nodeModel, type ModelInput } from "./design-panel/index"
import { sizeFromHundredths } from "./design-panel/index"
import { distributeWrites } from "./design-panel/index"
import { fillWrite } from "./design-panel/index"
import { colorRows, idsWithColor, replaceColorWrites } from "./design-panel/index"
import { propOf } from "@airdesign/doom"
import { editorCopy } from "@/copy/editor-copy"
import { optionCopy } from "@/copy/option-copy"
import { designCopy } from "@/copy/design-copy"
import { panelTitle } from "./design-panel/index"
import { hexes } from "./testing/design-adapter-art"
import { grow, landed, spot } from "./testing/doom-fixtures"
import { testTheme } from "@airdesign/doom/testing"

const theme = testTheme
const words = (chars: string, extra: Partial<doom.Text> = {}): doom.Text => ({
  chars,
  spans: [],
  paras: [{}],
  style: "body",
  resize: "widthAndHeight",
  alignV: "top",
  ...extra,
})

const built = grow([
  { type: "shape", name: "words", props: { box: spot(100, 100, 300, 60), text: words("Hello there") } },
  {
    type: "shape",
    name: "card",
    props: {
      box: spot(100, 300, 200, 100),
      geometry: { kind: "rect" },
      fills: [{ kind: "solid", color: hexes.blue }],
      strokes: [{ kind: "solid", color: { var: "accent2" } }],
      stroke: { weight: 2, align: "inside", dash: "dash" },
      radius: 8,
      opacity: 0.5,
    },
  },
  {
    type: "shape",
    name: "photo",
    props: {
      box: spot(500, 300, 200, 100),
      geometry: { kind: "rect" },
      fills: [{ kind: "image", asset: "a".repeat(64), fit: "fit" }],
    },
  },
  {
    type: "frame",
    name: "panel",
    props: { box: spot(0, 500, 400, 200), fills: [{ kind: "solid", color: { var: "background2" } }] },
    children: [],
  },
  {
    type: "shape",
    name: "rule",
    props: {
      box: spot(0, 0, 100, 0),
      geometry: {
        kind: "line",
        start: { x: 0, y: 0 },
        end: { x: 100, y: 0 },
        route: "straight",
        arrows: ["none", "none"],
      },
      strokes: [{ kind: "solid", color: hexes.red }],
      stroke: { weight: 4, align: "center", dash: "solid" },
    },
  },
  {
    type: "shape",
    name: "star",
    props: {
      box: spot(0, 0, 120, 120),
      geometry: { kind: "icon", name: "lucide/star" },
      strokes: [{ kind: "solid", color: { var: "text" } }],
      stroke: { weight: 10, align: "center", dash: "solid" },
    },
  },
  {
    type: "shape",
    name: "lambda",
    props: { box: spot(200, 0, 120, 120), geometry: { kind: "icon", name: "aws/lambda" } },
  },
])
const { ids, view, geometry } = built
const id = (name: string) => ids[name]!
const size = doom.deckOf(view).size
const slides = [] as readonly doom.NodeId[]

function modelOf(name: string, from = view): PanelModel {
  return nodeModel({ view: from, id: id(name), theme, slides })
}

function find(model: PanelModel, trait: string, field: string): PanelControl {
  const found = model.sections
    .flatMap((section) => section.strips.flat())
    .find((control) => control.trait === trait && control.field === field)
  if (found === undefined) throw new Error(`no ${trait}.${field}`)
  return found
}

function write(names: readonly string[], control: PanelControl, value: unknown, from = view): doom.Doom {
  const context: ChangeContext = { view: from, ids: names.map(id), geometry, size, slides }
  return landed(from, changeWrites(context, control, value))
}

const prop = <K extends doom.PropName>(from: doom.Doom, name: string, key: K) => propOf(from.nodes.get(id(name)), key)

describe("which panel a layer gets", () => {
  it("names the kind from the layer's props", () => {
    expect(kindOf(view, id("words"))).toBe("text")
    expect(kindOf(view, id("card"))).toBe("shape")
    expect(kindOf(view, id("photo"))).toBe("picture")
    expect(kindOf(view, id("star"))).toBe("icon")
    expect(kindOf(view, id("panel"))).toBe("frame")
    expect(kindOf(view, id("rule"))).toBe("connector")
  })
})

describe("text layer", () => {
  const model = modelOf("words")
  it("reads the old Text section from the layer's text and style", () => {
    const body = theme.textStyles.body
    expect(find(model, "text", "size").value).toBe(body.size * 100)
    expect(find(model, "text", "style").value).toBe("body")
    expect(find(model, "text", "weight").value).toBe("Regular")
    expect(find(model, "text", "align").value).toBe("left")
    expect(find(model, "text", "list").value).toBe("none")
    expect(find(model, "text", "bold").value).toBe(false)
    expect(find(model, "textFill", "value").value).toEqual({ solid: { var: "text" } })
  })

  it("writes size, weight, toggles, alignment, list and colour onto every span", () => {
    const sized = write(["words"], find(model, "text", "size"), 3200)
    expect(prop(sized, "words", "text")?.spans).toEqual([{ end: 11, size: 32 }])
    const bold = write(["words"], find(model, "text", "weight"), "Bold Italic")
    expect(prop(bold, "words", "text")?.spans).toEqual([{ end: 11, bold: true, italic: true }])
    const struck = write(["words"], find(model, "text", "strike"), true)
    expect(prop(struck, "words", "text")?.spans[0]?.strike).toBe(true)
    const centred = write(["words"], find(model, "text", "align"), "center")
    expect(prop(centred, "words", "text")?.paras[0]?.align).toBe("center")
    const listed = write(["words"], find(model, "text", "list"), "bullets")
    expect(prop(listed, "words", "text")?.paras[0]?.list).toBe("bullet")
    expect(
      prop(write(["words"], find(modelOf("words", listed), "text", "list"), "none", listed), "words", "text")?.paras[0]
        ?.list,
    ).toBeUndefined()
    const tinted = write(["words"], find(model, "textFill", "value"), { solid: hexes.red })
    expect(prop(tinted, "words", "text")?.spans[0]?.color).toBe(hexes.red)
  })

  it("keeps a numbered list's start number until the list changes", () => {
    const ranked = grow([
      { type: "shape", name: "risk", props: { box: spot(0, 0, 300, 60), text: doom.textFromMarkdown("2. b", "body") } },
    ])
    const risk = ranked.ids["risk"]!
    const listTo = (value: string) => {
      const control = find(nodeModel({ view: ranked.view, id: risk, theme, slides }), "text", "list")
      const context: ChangeContext = { view: ranked.view, ids: [risk], geometry: ranked.geometry, size, slides }
      return propOf(landed(ranked.view, changeWrites(context, control, value)).nodes.get(risk), "text")?.paras
    }
    expect(listTo("numbers")).toEqual([{ list: "number", startAt: 2 }])
    expect(listTo("bullets")).toEqual([{ list: "bullet" }])
    expect(listTo("none")).toEqual([{}])
  })

  it("takes every text number range from Doom, so the panel offers nothing Doom refuses", () => {
    const range = (field: string) => {
      const desc = find(model, "text", field).desc
      if (desc.kind !== "number") throw new Error(field)
      return desc
    }
    const size = range("size")
    expect([sizeFromHundredths(size.min), sizeFromHundredths(size.max)]).toEqual([
      doom.textLimits.size.min,
      doom.textLimits.size.max,
    ])
  })

  it("links a typed address over https, so the deck's link reader takes it", () => {
    const link = find(model, "link", "target")
    expect(prop(write(["words"], link, { kind: "url", url: "example.com/plan" }), "words", "link")).toBe(
      "https://example.com/plan",
    )
    expect(prop(write(["words"], link, { kind: "url", url: "mailto:jane@example.com" }), "words", "link")).toBe(
      "mailto:jane@example.com",
    )
  })

  it("shows the link of the words the caret is in, Mixed for mixed links, and the layer's own link when the caret is in none", () => {
    const linked = landed(view, [{ node: id("words"), prop: "link", value: "https://layer.example" }])
    const control = (words: ModelInput["words"]) =>
      find(nodeModel({ view: linked, id: id("words"), theme, slides, words }), "link", "target")
    expect(control({ from: 0, to: 5, link: "https://words.example", mixed: false })).toMatchObject({
      value: { kind: "url", url: "https://words.example" },
      mixed: false,
    })
    expect(control({ from: 0, to: 11, link: undefined, mixed: false })).toMatchObject({
      value: undefined,
      mixed: false,
    })
    expect(control({ from: 0, to: 11, link: undefined, mixed: true })).toMatchObject({
      value: undefined,
      mixed: true,
    })
    expect(control(null)).toMatchObject({
      value: { kind: "url", url: "https://layer.example" },
      mixed: false,
    })
  })

  it("a text style resets the size and weight a span set", () => {
    const sized = write(["words"], find(model, "text", "size"), 3200)
    const heading = write(["words"], find(modelOf("words", sized), "text", "style"), "heading", sized)
    expect(prop(heading, "words", "text")?.style).toBe("heading")
    expect(prop(heading, "words", "text")?.spans[0]?.size).toBeUndefined()
  })

  it("shows the weight Bold when the style is bold", () => {
    const titled = write(["words"], find(model, "text", "style"), "title")
    expect(find(modelOf("words", titled), "text", "weight").value).toBe(
      theme.textStyles.title.weight >= 600 ? "Bold" : "Regular",
    )
  })
})

describe("shape layer", () => {
  const model = modelOf("card")
  it("reads fill and border", () => {
    expect(find(model, "fills", "paint").value).toEqual({ solid: hexes.blue })
    expect(find(model, "border", "border").value).toBe("dash")
    expect(find(model, "border", "color").value).toEqual({ var: "accent2" })
  })

  it("writes the paint, switching between solid, gradient and none", () => {
    const solid = write(["card"], find(model, "fills", "paint"), { solid: { var: "accent1" } })
    expect(prop(solid, "card", "fills")).toEqual([{ kind: "solid", color: { var: "accent1" } }])
    const gradient = write(["card"], find(model, "fills", "paint"), {
      gradient: {
        stops: [
          { pos: 0, color: { var: "accent1" } },
          { pos: 100_000, color: hexes.white },
        ],
        shade: { linear: { angle: 90 * 60_000, scaled: false } },
        rotateWithShape: true,
      },
    })
    expect(prop(gradient, "card", "fills")).toEqual([
      {
        kind: "gradient",
        shape: "linear",
        angle: 90,
        stops: [
          { at: 0, color: { var: "accent1" } },
          { at: 1, color: hexes.white },
        ],
      },
    ])
    expect(find(modelOf("card", gradient), "fills", "paint").value).toMatchObject({
      gradient: { shade: { linear: { angle: 90 * 60_000 } } },
    })
    expect(prop(write(["card"], find(model, "fills", "paint"), { none: true }), "card", "fills")).toBeUndefined()
  })

  it("offers a gradient only the stops, direction and angle a Doom gradient keeps", () => {
    const outline = (desc: Desc): unknown => {
      if (desc.kind === "record")
        return Object.fromEntries(Object.entries(desc.fields).map(([name, each]) => [name, outline(each)]))
      if (desc.kind === "union")
        return Object.fromEntries(Object.entries(desc.cases).map(([name, each]) => [name, outline(each)]))
      return desc.kind
    }
    const paint = find(model, "fills", "paint").desc
    expect(paint.kind === "union" ? outline(paint.cases.gradient!) : undefined).toEqual({
      stops: "list",
      shade: { linear: { angle: "number" }, path: {} },
    })
  })

  it("writes border style and colour", () => {
    expect(prop(write(["card"], find(model, "border", "border"), "none"), "card", "strokes")).toBeUndefined()
    expect(prop(write(["card"], find(model, "border", "border"), "dot"), "card", "stroke")?.dash).toBe("dot")
    expect(prop(write(["card"], find(model, "border", "color"), hexes.green), "card", "strokes")).toEqual([
      { kind: "solid", color: hexes.green },
    ])
  })

  it("turning the border on gives a layer with none a visible one", () => {
    const bare = write(["panel"], find(modelOf("panel"), "fills", "paint"), { solid: hexes.white })
    const bordered = write(["panel"], find(modelOf("panel", bare), "border", "border"), "solid", bare)
    expect(prop(bordered, "panel", "strokes")).toEqual([{ kind: "solid", color: { var: "text" } }])
    expect(prop(bordered, "panel", "stroke")?.dash).toBe("solid")
  })

  it("keeps a fill's other layers when it changes the top one", () => {
    const stacked = fillWrite(
      [
        { kind: "solid", color: hexes.grey1 },
        { kind: "solid", color: hexes.grey2 },
      ],
      { solid: hexes.grey3 },
    )
    expect(stacked).toEqual([
      { kind: "solid", color: hexes.grey1 },
      { kind: "solid", color: hexes.grey3 },
    ])
  })
})

describe("picture, icon, frame and line", () => {
  it("shows a picture's fit and writes it back on the image fill", () => {
    const model = modelOf("photo")
    expect(find(model, "image", "mode").value).toBe("fit")
    const filled = write(["photo"], find(model, "image", "mode"), "fill")
    expect(prop(filled, "photo", "fills")).toEqual([{ kind: "image", asset: "a".repeat(64), fit: "fill" }])
  })

  it("names the image paint Image, as the Doom paint kinds do", () => {
    expect(optionCopy.image).toBe(editorCopy.paintKinds.image)
  })

  it("titles an icon's panel Icon and a picture's Image", () => {
    expect(panelTitle(modelOf("star"))).toBe(designCopy.titles.icon)
    expect(panelTitle(modelOf("photo"))).toBe(designCopy.titles.picture)
  })

  it("shows an icon's colour and writes it to its stroke", () => {
    const model = modelOf("star")
    expect(find(model, "image", "color").value).toEqual({ var: "text" })
    const coloured = write(["star"], find(model, "image", "color"), { var: "accent1" })
    expect(prop(coloured, "star", "strokes")).toEqual([{ kind: "solid", color: { var: "accent1" } }])
  })

  it("shows a pack icon as Original or one colour, and writes each choice as one change", () => {
    const original = find(modelOf("lambda"), "image", "color")
    expect(original.value).toEqual({ original: true })
    expect(original.desc).toMatchObject({
      kind: "union",
      cases: { original: { kind: "mark" }, color: { kind: "color" } },
    })
    const coloured = write(["lambda"], original, { color: { var: "accent5" } })
    expect(prop(coloured, "lambda", "strokes")).toEqual([{ kind: "solid", color: { var: "accent5" } }])
    const shown = find(modelOf("lambda", coloured), "image", "color")
    expect(shown.value).toEqual({ color: { var: "accent5" } })
    const back = write(["lambda"], shown, { original: true }, coloured)
    expect(prop(back, "lambda", "strokes") ?? []).toEqual([])
  })

  it("shows a frame's fill, and a line's border without a none choice", () => {
    expect(find(modelOf("panel"), "fills", "paint").value).toEqual({ solid: { var: "background2" } })
    const line = modelOf("rule")
    expect(find(line, "border", "border").desc).toEqual({ kind: "choice", options: ["solid", "dash", "dot"] })
    expect(find(line, "border", "color").value).toEqual(hexes.red)
    expect(() => find(line, "fills", "paint")).toThrow()
    expect(() => find(line, "text", "style")).toThrow()
  })

  it("shows a labelled line's words and writes their style", () => {
    const labelled = landed(view, [
      {
        node: id("rule"),
        prop: "text",
        value: { ...doom.textFromMarkdown("Reads", "caption"), resize: "widthAndHeight" },
      },
    ])
    const line = modelOf("rule", labelled)
    expect(line.sections.map((section) => section.trait)).toEqual(["alignment", "appearance", "text", "border"])
    expect(find(line, "text", "style").value).toBe("caption")
    const restyled = write(["rule"], find(line, "text", "style"), "label", labelled)
    expect(prop(restyled, "rule", "text")?.style).toBe("label")
  })
})

describe("several layers", () => {
  it("shows the shared controls, marks differing values mixed and writes every layer", () => {
    const many = panelOfMany([modelOf("card"), modelOf("panel")])
    expect(many.kind).toBe("many")
    const fill = find(many, "fills", "paint")
    expect(fill.mixed).toBe(true)
    const next = write(["card", "panel"], fill, { solid: hexes.red })
    expect(prop(next, "card", "fills")).toEqual([{ kind: "solid", color: hexes.red }])
    expect(prop(next, "panel", "fills")).toEqual([{ kind: "solid", color: hexes.red }])
  })

  it("aligns every selected layer to the selection's edge", () => {
    const many = panelOfMany([modelOf("card"), modelOf("panel")])
    const aligned = write(["card", "panel"], find(many, "box", "align"), "left")
    expect(prop(aligned, "card", "box")?.x).toBe(prop(aligned, "panel", "box")?.x)
  })
})

describe("selection colours", () => {
  const scope = { slide: built.slides[0]!, ids: [] as readonly doom.NodeId[] }

  it("lists each colour the slide's layers use once, darkest first, with the colour Doom stores", () => {
    const rows = colorRows(view, theme, scope)
    const shown = rows.map((row) => row.hex)
    expect(new Set(shown).size).toBe(shown.length)
    expect(shown).toContain("336699")
    expect(rows.find((row) => row.hex === "336699")?.color).toEqual(hexes.blue)
    const brightness = (hex: string) =>
      0.2126 * Number.parseInt(hex.slice(0, 2), 16) +
      0.7152 * Number.parseInt(hex.slice(2, 4), 16) +
      0.0722 * Number.parseInt(hex.slice(4, 6), 16)
    expect(shown.map(brightness)).toEqual([...shown.map(brightness)].sort((a, b) => a - b))
  })

  it("replaces one colour in fills, strokes and text on every layer that uses it", () => {
    const next = landed(view, replaceColorWrites(view, theme, scope, "336699", { var: "accent3" }))
    expect(prop(next, "card", "fills")).toEqual([{ kind: "solid", color: { var: "accent3" } }])
    expect(prop(next, "card", "strokes")).toEqual(prop(view, "card", "strokes"))
  })

  it("finds the layers that use a colour so the target button can select them", () => {
    expect(idsWithColor(view, theme, scope, "336699")).toEqual([id("card")])
  })

  it("limits the list to the selected layers and what is inside them", () => {
    const only = colorRows(view, theme, { slide: scope.slide, ids: [id("card")] })
    expect(only.map((row) => row.hex)).toContain("336699")
    expect(only.map((row) => row.hex)).not.toContain("FF0000")
  })
})

describe("distribute", () => {
  it("spaces three layers evenly across and writes nothing for two", () => {
    const names = ["card", "photo", "panel"]
    const spaced = landed(view, distributeWrites(view, geometry, names.map(id), "vertical"))
    const tops = names.map((name) => prop(spaced, name, "box")?.y ?? 0).sort((a, b) => a - b)
    const height = (name: string) => prop(spaced, name, "box")?.h ?? 0
    const ordered = names.map((name) => ({ name, y: prop(spaced, name, "box")?.y ?? 0 })).sort((a, b) => a.y - b.y)
    const gap1 = ordered[1]!.y - (ordered[0]!.y + height(ordered[0]!.name))
    const gap2 = ordered[2]!.y - (ordered[1]!.y + height(ordered[1]!.name))
    expect(Math.abs(gap1 - gap2)).toBeLessThan(1)
    expect(tops).toHaveLength(3)
    expect(distributeWrites(view, geometry, [id("photo"), id("card")], "vertical")).toEqual([])
  })
})
