import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { emphases } from "./block-props.js"
import { avatarSizes, initialsOf } from "./parts/avatar.js"
import { kitFor } from "./parts/index.js"
import { markShare } from "./parts/logo.js"
import { maskShapes } from "./parts/picture-mask.js"
import { drawnPart, looks } from "./testing/drawn-part.js"
import { layersOf } from "./testing/layers.js"
import { variablesOf } from "./variables.js"

const photo = "a".repeat(64)
const textOf = (stored: doom.Node) => doom.propOf(stored, "text")
const fillOf = (stored: doom.Node) => doom.propOf(stored, "fills")?.[0]

const refusal = (name: string, props: Readonly<Record<string, unknown>>) => {
  try {
    kitFor({ name: "Sample" }).part(name, props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`${name} drew ${JSON.stringify(props)}`)
}

describe("the avatar", () => {
  for (const look of looks)
    it(`draws a photo or initials at every size and emphasis alone in ${look.label} with no problems`, () => {
      const variables = variablesOf(look.theme, look.format.size)
      for (const size of avatarSizes)
        for (const emphasis of emphases)
          for (const picture of [photo, ""]) {
            const drawn = drawnPart(
              (kit) => kit.part("avatar", { name: "Face", person: "Maya Chen", picture, size, emphasis }),
              look,
            )
            expect(drawn.problems, `${size} ${emphasis} ${picture}`).toEqual([])
            const face = drawn.layer("Face")
            const side = variables[`sizing.avatar.${size}`]
            expect(face.box).toMatchObject({ w: side, h: side })
            expect(face.resolved.geometry).toMatchObject({ kind: "ellipse" })
            if (picture === "") expect(textOf(face.stored)).toMatchObject({ chars: "MC", fontRole: "body" })
            else expect(fillOf(face.stored)).toMatchObject({ kind: "image", asset: photo, fit: "fill" })
          }
    })

  it("takes the first letters of the first and last names, and one letter from one name", () => {
    expect(["Maya Chen", "  ana maria  de souza ", "Ólafur", "Ngô Bảo Châu"].map(initialsOf)).toEqual([
      "MC",
      "AS",
      "Ó",
      "NC",
    ])
  })

  it("refuses an avatar with no one named and a picture that is not an asset hash, naming the field", () => {
    expect(refusal("avatar", { person: " " })).toMatchObject({ field: "person" })
    expect(refusal("avatar", { picture: "https://example.com/face.png" })).toMatchObject({ field: "picture" })
  })
})

describe("the logo", () => {
  const ratios = [0.25, 0.5, 1, 2, 3, 4, 8]

  it("gives every logo the area of one logo-size square, inside a box twice as wide as tall", () => {
    for (const ratio of ratios) {
      const { w, h } = markShare(ratio)
      expect(w <= 1 && h <= 1, String(ratio)).toBe(true)
      expect((w * 2) / h).toBeCloseTo(ratio)
      if (ratio >= 1 && ratio <= 4) expect(w * 2 * h).toBeCloseTo(1)
    }
    expect(markShare(4)).toEqual({ w: 1, h: 0.5 })
    expect(markShare(0.5).w).toBeCloseTo(0.25)
    expect(markShare(0.5).h).toBe(1)
  })

  for (const look of looks)
    it(`draws a mark of any shape, or the company's name, alone in ${look.label} with no problems`, () => {
      const variables = variablesOf(look.theme, look.format.size)
      const size = Number(variables["part.logo.size"])
      expect(variables["part.logo.width"]).toBe(size * 2)
      for (const emphasis of emphases) {
        for (const ratio of ratios)
          for (const align of ["center", "left"] as const) {
            const drawn = drawnPart(
              (kit) =>
                kit.part("logo", {
                  name: "Logo",
                  company: "Northwind",
                  picture: photo,
                  ratio,
                  align,
                  on: "slide",
                  emphasis,
                }),
              look,
            )
            expect(drawn.problems, `${String(ratio)} ${align} ${emphasis}`).toEqual([])
            const box = drawn.layer("Logo").box
            const mark = drawn.layer("Logo mark").box
            expect(box).toMatchObject({ w: size * 2, h: size })
            expect(mark.w / mark.h).toBeCloseTo(ratio, 1)
            if (ratio >= 1 && ratio <= 4) expect(Math.abs(mark.w * mark.h - size * size)).toBeLessThan(size)
            expect(mark.y - box.y).toBeCloseTo(box.y + box.h - mark.y - mark.h, 0)
            if (align === "left") expect(mark.x).toBe(box.x)
            else expect(mark.x - box.x).toBeCloseTo(box.x + box.w - mark.x - mark.w, 0)
          }
        const named = drawnPart(
          (kit) => kit.part("logo", { name: "Logo", company: "Northwind", on: "slide", emphasis }),
          look,
        )
        expect(named.problems, emphasis).toEqual([])
        expect(textOf(named.layer("Logo name").stored)?.chars).toBe("Northwind")
      }
    })

  it("greys a muted logo's picture and keeps its colours otherwise", () => {
    const look = looks[0]!
    const fill = (emphasis: string) =>
      fillOf(
        drawnPart((kit) => kit.part("logo", { name: "Logo", picture: photo, emphasis }), look).layer("Logo mark")
          .stored,
      )
    expect(fill("muted")).toMatchObject({ filters: { saturation: -1 } })
    expect(fill("default")).not.toHaveProperty("filters")
  })

  it("refuses a ratio outside 0.1 to 20, naming the field", () => {
    expect(refusal("logo", { ratio: 0 })).toMatchObject({ field: "ratio" })
    expect(refusal("logo", { ratio: 40 })).toMatchObject({ field: "ratio" })
  })
})

describe("the picture mask", () => {
  for (const look of looks)
    it(`crops a picture into every shape, or shows an empty frame, alone in ${look.label} with no problems`, () => {
      const variables = variablesOf(look.theme, look.format.size)
      for (const shape of maskShapes)
        for (const emphasis of emphases)
          for (const picture of [photo, ""]) {
            const drawn = drawnPart(
              (kit) =>
                kit.part(
                  "picture-mask",
                  { name: "Photo", picture, shape, emphasis },
                  {
                    sizing: { w: "fixed", h: "fixed" },
                    box: { x: 0, y: 0, w: 480, h: 320, rotation: 0, flipH: false, flipV: false },
                  },
                ),
              look,
            )
            expect(drawn.problems, `${shape} ${emphasis}`).toEqual([])
            const { resolved, stored } = drawn.layer("Photo")
            expect(resolved.geometry).toMatchObject({ kind: shape === "circle" ? "ellipse" : "rect" })
            expect(doom.propOf(stored, "radius")).toBe(shape === "rounded" ? variables["radius.card"] : 0)
            expect(fillOf(stored)).toMatchObject(picture === "" ? { kind: "solid" } : { kind: "image", fit: "fill" })
          }
    })
})

describe("the picture with caption", () => {
  it.each(looks)("sets the titled sample above its credited photo in $label", ({ theme, format }) => {
    const layers = layersOf("picture-with-caption", theme, format)
    const title = layers.find(({ chars }) => chars === "The CMA CGM Tosca at dusk")
    const picture = layers.find(({ name }) => name === "Evidence picture")
    const caption = layers.find(({ name }) => name === "Evidence caption")

    expect(title).toBeDefined()
    expect(picture).toBeDefined()
    expect(title!.box.y + title!.box.h).toBeLessThan(picture!.box.y)
    expect(caption?.chars).toContain("Alf van Beem, Wikimedia Commons, CC0.")
  })

  for (const look of looks)
    it(`sets the caption below the picture, a little narrower than it, alone in ${look.label} with no problems`, () => {
      for (const emphasis of emphases) {
        const drawn = drawnPart(
          (kit) =>
            kit.part(
              "picture-with-caption",
              { name: "Evidence", picture: photo, emphasis },
              {
                sizing: { w: "fixed", h: "fixed" },
                box: { x: 0, y: 0, w: 960, h: 600, rotation: 0, flipH: false, flipV: false },
              },
            ),
          look,
        )
        expect(drawn.problems, emphasis).toEqual([])
        const picture = drawn.layer("Evidence picture").box
        const caption = drawn.layer("Evidence caption")
        const size = caption.resolved.text!.lines[0]!.runs[0]!.size
        const gap = (caption.box.y - (picture.y + picture.h)) / size
        expect(gap).toBeGreaterThanOrEqual(0.41)
        expect(gap).toBeLessThanOrEqual(1.1)
        expect((caption.box.w / picture.w) * 100).toBeGreaterThanOrEqual(68.1)
        expect((caption.box.w / picture.w) * 100).toBeLessThanOrEqual(99.5)
        expect(size).toBeGreaterThanOrEqual(22.1)
        expect(size).toBeLessThanOrEqual(43.9)
      }
    })

  it("builds from the picture mask and caption parts only", () => {
    const tree = kitFor({ name: "Sample" }).part("picture-with-caption", { name: "Evidence" })
    expect(tree.children?.map(({ name }) => name)).toEqual(["Evidence picture", "Evidence caption room"])
  })
})
