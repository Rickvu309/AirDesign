import { describe, expect, it } from "vitest"
import { doomFaces } from "../index.js"
import { block, label, plainTheme } from "../testing/doom-fixtures-art.js"
import { doomFromTree } from "../history/doom-tree.js"

type Nodes = Parameters<typeof doomFromTree>[0]["slides"][number]["children"]
const lora = { ...plainTheme, fonts: { heading: "Lora", body: "Inter" } }
const faces = (nodes: Nodes, theme: typeof plainTheme = lora) =>
  doomFaces(doomFromTree({ theme, slides: [{ children: nodes }] }).doom)

describe("doomFaces", () => {
  it("asks for the regular and bold face of each theme font", () => {
    expect(faces([]).faces).toEqual([
      { font: "Lora", bold: false, italic: false },
      { font: "Lora", bold: true, italic: false },
      { font: "Inter", bold: false, italic: false },
      { font: "Inter", bold: true, italic: false },
    ])
  })

  it("asks for the face each text style's weight paints, for theme fonts and span fonts", () => {
    const weighted = {
      ...lora,
      textStyles: {
        ...lora.textStyles,
        title: { ...lora.textStyles.title, font: "heading", weight: 600 },
        label: { ...lora.textStyles.label, font: "body", weight: 500 },
      },
    } as const
    const fonts = faces([label("t", "M", {}, { spans: [{ end: 1, font: "Fira Code" }] })], weighted).faces.map(
      (face) => face.font,
    )
    expect(fonts).toEqual(
      expect.arrayContaining(["Lora SemiBold", "Inter Medium", "Fira Code SemiBold", "Fira Code Medium", "Lora"]),
    )
  })

  it("adds a font a span names, and the italic faces only when a span is italic", () => {
    const wanted = faces([
      label(
        "t",
        "ab",
        {},
        {
          spans: [
            { end: 1, font: "Fira Code" },
            { end: 2, italic: true },
          ],
        },
      ),
    ])
    expect(wanted.faces).toContainEqual({ font: "Fira Code", bold: true, italic: false })
    const named = faces([label("n", "M", {}, { spans: [{ end: 1, font: "Source Serif 4 SemiBold" }] })])
    expect(named.faces).toContainEqual({ font: "Source Serif 4", bold: true, italic: false })
    expect(named.faces).toContainEqual({ font: "Source Serif 4 SemiBold", bold: false, italic: false })
    expect(wanted.faces).toContainEqual({ font: "Inter", bold: false, italic: true })
    expect(faces([]).faces.some((face) => face.italic)).toBe(false)
  })

  it("gives the words to measure: every text and the plain alphabet", () => {
    const texts = faces([label("t", "hello", {}), label("u", "Zürich", {}), block("b", 1, 1)]).texts
    expect(texts).toEqual(expect.arrayContaining(["hello", "Zürich"]))
    expect(texts.join("")).toMatch(/0123456789/)
    expect(texts.join("")).toContain("•")
  })
})
