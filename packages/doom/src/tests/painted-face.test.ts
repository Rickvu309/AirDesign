import { describe, expect, it } from "vitest"
import type { FontWidths } from "../layout/line-breaks.js"
import { type Text, measureWith } from "../index.js"
import { familyOf, paintedFace, storedFace } from "../model/painted-face.js"
import { textOf, theme } from "../testing/sample-deck.js"

const plain = {
  ...theme(),
  fonts: { heading: "Inter SemiBold", body: "Inter" },
}
const words = (chars: string, extra: Partial<Text> = {}): Text => ({ ...textOf(chars), ...extra })
const widths: FontWidths = {
  "Inter SemiBold": { ascent: 1, descent: 0, advances: { M: 0.5 } },
  "Inter SemiBold|bold": { ascent: 1, descent: 0, advances: { M: 0.5 } },
  "Inter ExtraBold": { ascent: 1, descent: 0, advances: { M: 0.7 } },
  "Inter|bold": { ascent: 1, descent: 0, advances: { M: 0.8 } },
  Inter: { ascent: 1, descent: 0, advances: { M: 0.4 } },
}
const measure = measureWith(widths)

const named = [
  ["Thin", 100],
  ["ExtraLight", 200],
  ["Light", 300],
  ["Medium", 500],
  ["SemiBold", 600],
  ["ExtraBold", 800],
  ["Black", 900],
] as const

describe("paintedFace", () => {
  it("reads a named face as that weight, and Regular or Bold as the family with the bold flag", () => {
    expect(paintedFace("Inter", 400, false)).toEqual({
      family: "Inter",
      font: "Inter",
      weight: 400,
      name: "Regular",
      bold: false,
    })
    expect(paintedFace("Inter", 400, true)).toEqual({
      family: "Inter",
      font: "Inter",
      weight: 700,
      name: "Bold",
      bold: true,
    })
    expect(paintedFace("Inter SemiBold", 400, undefined)).toEqual({
      family: "Inter",
      font: "Inter SemiBold",
      weight: 600,
      name: "SemiBold",
      bold: false,
    })
    for (const [name, weight] of named) {
      expect(paintedFace(`Inter ${name}`, 400, false)).toMatchObject({
        family: "Inter",
        weight,
        name,
        font: `Inter ${name}`,
      })
    }
    expect(paintedFace("Open Sans Semi Bold", 400, false)).toMatchObject({
      family: "Open Sans",
      weight: 600,
      name: "SemiBold",
    })
  })

  it("paints the bold flag on any named weight as Bold, and the named face again when the flag is off", () => {
    for (const [name] of named) {
      expect(paintedFace(`Inter ${name}`, 400, true)).toEqual({
        family: "Inter",
        font: "Inter",
        weight: 700,
        name: "Bold",
        bold: true,
      })
      expect(paintedFace(`Inter ${name}`, 400, false).name).toBe(name)
    }
  })

  it("paints a plain family's style weight as its own named face, with Bold as the family and the bold flag", () => {
    const weights = [100, 300, 400, 449, 450, 500, 600, 650, 700, 900]
    expect(weights.map((weight) => paintedFace("Inter", weight, undefined).font)).toEqual([
      "Inter Thin",
      "Inter Light",
      "Inter",
      "Inter",
      "Inter Medium",
      "Inter Medium",
      "Inter SemiBold",
      "Inter",
      "Inter",
      "Inter Black",
    ])
    expect(paintedFace("Source Serif 4", 600, undefined)).toEqual({
      family: "Source Serif 4",
      font: "Source Serif 4 SemiBold",
      weight: 600,
      name: "SemiBold",
      bold: false,
    })
    expect(paintedFace("Inter", 650, undefined)).toMatchObject({ name: "Bold", bold: true })
    expect(paintedFace("Inter", 700, undefined)).toMatchObject({ name: "Bold", bold: true })
  })

  it("keeps the bold flag meaning Bold when on and Regular when off, as a span stores a picked weight", () => {
    expect(paintedFace("Inter", 500, true)).toMatchObject({ font: "Inter", name: "Bold", bold: true })
    expect(paintedFace("Inter", 600, true)).toMatchObject({ font: "Inter", name: "Bold", bold: true })
    expect(paintedFace("Inter", 700, false)).toMatchObject({ font: "Inter", name: "Regular", bold: false })
    expect(paintedFace("Inter", 600, false)).toMatchObject({ font: "Inter", name: "Regular", bold: false })
    expect(paintedFace("Inter SemiBold", 700, undefined)).toMatchObject({ name: "SemiBold", bold: false })
    expect(paintedFace("Inter Light", 600, undefined)).toMatchObject({ font: "Inter Light", name: "Light" })
  })

  it("paints the four named weights as four different faces", () => {
    const faces = [400, 500, 600, 700].map((weight) => paintedFace("Source Serif 4", weight, undefined))
    expect(faces.map(({ name }) => name)).toEqual(["Regular", "Medium", "SemiBold", "Bold"])
    expect(new Set(faces.map(({ font, bold }) => `${font}|${String(bold)}`)).size).toBe(4)
  })

  it("says which face to paint as a family at 700, and is the one rule measure uses", () => {
    for (const style of [400, 500, 600, 700])
      for (const bold of [undefined, false, true]) {
        for (const font of ["Inter", "Inter SemiBold", "Inter Medium"]) {
          const painted = paintedFace(font, style, bold)
          const run = measure(
            words("M", {
              spans: [{ end: 1, ...(font === "Inter" ? {} : { font }), ...(bold === undefined ? {} : { bold }) }],
            }),
            {
              ...plain,
              fonts: { heading: font, body: font },
              textStyles: { ...plain.textStyles, body: { ...plain.textStyles.body, weight: style } },
            },
            null,
          ).lines[0]?.runs[0]
          expect(run).toMatchObject({ font: painted.font, bold: painted.bold })
        }
      }
  })

  it("does not split a catalog family whose name ends in a weight", () => {
    for (const family of ["Archivo Black", "Love Light", "Shadows Into Light"]) {
      expect(familyOf(family)).toBe(family)
      expect(paintedFace(family, 400, true)).toMatchObject({ family, font: family, weight: 700, name: "Bold" })
    }
  })

  it("stores Bold as the bold flag and every other weight as its named face", () => {
    expect(storedFace("Inter", "Bold")).toEqual({ font: "Inter", bold: true })
    expect(storedFace("Inter", 700)).toEqual({ font: "Inter", bold: true })
    expect(storedFace("Inter", "Regular")).toEqual({ font: "Inter", bold: false })
    expect(storedFace("Inter", "SemiBold")).toEqual({ font: "Inter SemiBold", bold: false })
    expect(storedFace("Open Sans", "ExtraBold")).toEqual({ font: "Open Sans ExtraBold", bold: false })
  })
})

describe("measure of a named face", () => {
  it("uses the family's bold advance when the bold flag is on, and the named face when it is off", () => {
    const heading = words("M", { style: "heading" })
    const resting = measure(heading, plain, null)
    const bold = measure({ ...heading, spans: [{ end: 1, bold: true }] }, plain, null)
    const back = measure({ ...heading, spans: [{ end: 1 }] }, plain, null)
    expect(resting.lines[0]?.runs[0]).toMatchObject({ font: "Inter SemiBold" })
    expect(bold.lines[0]?.runs[0]).toMatchObject({ font: "Inter", bold: true })
    expect(bold.w).toBeGreaterThan(resting.w)
    expect(back.w).toBeCloseTo(resting.w)
    expect(back.lines[0]?.runs[0]?.font).toBe("Inter SemiBold")

    const heavy = measure(words("M", { spans: [{ end: 1, font: "Inter ExtraBold", bold: true }] }), plain, null)
    const released = measure(words("M", { spans: [{ end: 1, font: "Inter ExtraBold" }] }), plain, null)
    expect(heavy.lines[0]?.runs[0]).toMatchObject({ font: "Inter", bold: true })
    expect(heavy.w).toBeGreaterThan(released.w)
    expect(released.lines[0]?.runs[0]).toMatchObject({ font: "Inter ExtraBold", bold: false })
  })

  it("measures a style weight of 600 on a plain family as SemiBold, and the bold flag on it as Bold", () => {
    const label = { ...plain, textStyles: { ...plain.textStyles, label: { ...plain.textStyles.label, weight: 600 } } }
    const resting = measure(words("M", { style: "label" }), label, null)
    const bold = measure(words("M", { style: "label", spans: [{ end: 1, bold: true }] }), label, null)
    const medium = { ...plain, textStyles: { ...plain.textStyles, label: { ...plain.textStyles.label, weight: 500 } } }
    expect(resting.lines[0]?.runs[0]).toMatchObject({ font: "Inter SemiBold", bold: false })
    expect(bold.lines[0]?.runs[0]).toMatchObject({ font: "Inter", bold: true })
    expect(measure(words("M", { style: "label" }), medium, null).lines[0]?.runs[0]).toMatchObject({
      font: "Inter Medium",
      bold: false,
    })
    expect(bold.w).toBeGreaterThan(resting.w)
  })
})
