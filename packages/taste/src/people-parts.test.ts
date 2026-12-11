import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { emphases } from "./tree/index.js"
import { kitFor } from "./parts/index.js"
import { avatarSizes, initialsOf, markShare, maskShapes } from "./parts/testing.js"
import { drawnPart, looks } from "./testing/drawn-part.js"
import { layersOf } from "./testing/layers.js"
import { variablesOf } from "./variables/index.js"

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
  it("makes initials larger as avatars grow", () => {
    const sizes = avatarSizes.map(
      (size) =>
        drawnPart((kit) => kit.part("avatar", { name: "Face", person: "Maya Chen", size }), looks[0]!).layer("Face")
          .resolved.text?.lines[0]?.runs[0]?.size,
    )
    expect(sizes).toEqual([24, 28, 40])
  })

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
  const lean = 0.15

  it("keeps each mark's shape inside its box and gives a wider mark more area, so a solid square badge does not outweigh a thin wordmark", () => {
    const areas = ratios.map((ratio) => {
      const { w, h } = markShare(ratio, lean)
      expect(w <= 1 && h <= 1, String(ratio)).toBe(true)
      expect((w * 2) / h).toBeCloseTo(ratio)
      return w * 2 * h
    })
    for (const [at, area] of areas.entries())
      if (at > 0 && ratios[at]! <= 4) expect(area).toBeGreaterThan(areas[at - 1]!)
    expect(markShare(4, lean)).toEqual({ w: 1, h: 0.5 })
    expect(markShare(1, lean).h).toBeLessThan(0.85)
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
            if (ratio >= 1 && ratio <= 4) expect(mark.w * mark.h).toBeLessThanOrEqual(size * size + size)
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
    const title = layers.find(({ chars }) => chars === "The harbour breakwater in late light")
    const picture = layers.find(({ name }) => name === "Evidence picture")
    const caption = layers.find(({ name }) => name === "Evidence caption")

    expect(title).toBeDefined()
    expect(picture).toBeDefined()
    expect(title!.box.y + title!.box.h).toBeLessThan(picture!.box.y)
    expect(caption?.chars).toContain("Wilfredo Rodríguez, Wikimedia Commons, CC0.")
  })

  it.each(looks)("keeps the caption narrower than the picture and below it in $label", ({ theme, format }) => {
    const layers = layersOf("picture-with-caption", theme, format)
    const picture = layers.find(({ name }) => name === "Evidence picture")!
    const caption = layers.find(({ name }) => name === "Evidence caption")!
    const gap = (caption.box.y - (picture.box.y + picture.box.h)) / caption.fontSize!
    expect(gap).toBeGreaterThanOrEqual(0.41)
    expect(gap).toBeLessThanOrEqual(1.1)
    expect(caption.box.w / picture.box.w).toBeGreaterThanOrEqual(0.681)
    expect(caption.box.w / picture.box.w).toBeLessThanOrEqual(0.995)
  })
})
