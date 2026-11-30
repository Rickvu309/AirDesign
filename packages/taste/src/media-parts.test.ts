import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { emphases } from "./block-props.js"
import { iconSizes } from "./parts/icon-badge.js"
import { kitFor } from "./parts/index.js"
import { style } from "./styles.js"
import { drawnPart, looks } from "./testing/drawn-part.js"
import { variablesOf } from "./variables.js"

const photo = "a".repeat(64)
const clip = "https://example.com/launch.mp4"
const fillOf = (stored: doom.Node) => doom.propOf(stored, "fills")?.[0]
const middle = (box: doom.Box) => ({ x: box.x + box.w / 2, y: box.y + box.h / 2 })
const placed = (w: number, h: number) =>
  ({
    sizing: { w: "fixed", h: "fixed" },
    box: { x: 0, y: 0, w, h, rotation: 0, flipH: false, flipV: false },
  }) as const

const refusal = (name: string, props: Readonly<Record<string, unknown>>) => {
  try {
    kitFor({ name: "Sample" }).part(name, props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`${name} drew ${JSON.stringify(props)}`)
}

describe("the logo tile", () => {
  const ratios = [0.25, 0.5, 1, 2, 4, 8]

  for (const look of looks)
    it(`centres a logo of any shape, or the company's name, in its slot alone in ${look.label} with no problems`, () => {
      const variables = variablesOf(look.theme, look.format.size)
      const inset = { x: Number(variables["part.logo-tile.inset.x"]), y: Number(variables["part.logo-tile.inset.y"]) }
      for (const emphasis of emphases)
        for (const picture of [photo, ""])
          for (const ratio of picture === "" ? [1] : ratios) {
            const drawn = drawnPart(
              (kit) => kit.part("logo-tile", { name: "Tile", company: "Northwind", picture, ratio, emphasis }),
              look,
            )
            const said = `${String(ratio)} ${emphasis} ${picture === "" ? "name" : "mark"}`
            expect(drawn.problems, said).toEqual([])
            const slot = drawn.layer("Tile").box
            const logo = drawn.layer("Tile logo").box
            expect(slot, said).toMatchObject({ w: logo.w + inset.x * 2, h: logo.h + inset.y * 2 })
            expect(middle(logo).x).toBeCloseTo(middle(slot).x, 0)
            expect(middle(logo).y).toBeCloseTo(middle(slot).y, 0)
            const fill = (logo.w / slot.w) * 100
            expect(fill, said).toBeGreaterThanOrEqual(65.3)
            expect(fill, said).toBeLessThanOrEqual(86.7)
          }
    })

  it("keeps the logo centred when a block stretches the slot into a grid cell", () => {
    for (const ratio of [0.5, 4]) {
      const drawn = drawnPart(
        (kit) => kit.part("logo-tile", { name: "Tile", picture: photo, ratio }, placed(280, 176)),
        looks[0]!,
      )
      expect(drawn.problems).toEqual([])
      const slot = drawn.layer("Tile").box
      const mark = drawn.layer("Tile logo mark").box
      expect(slot).toMatchObject({ w: 280, h: 176 })
      expect(middle(mark).x).toBeCloseTo(middle(slot).x, 0)
      expect(middle(mark).y).toBeCloseTo(middle(slot).y, 0)
    }
  })

  it("sets every muted logo in one grey tone, a picture greyed and a name in the muted text colour", () => {
    const look = looks[0]!
    const muted = (picture: string) =>
      drawnPart((kit) => kit.part("logo-tile", { name: "Tile", picture, emphasis: "muted" }), look)
    expect(fillOf(muted(photo).layer("Tile logo mark").stored)).toMatchObject({ filters: { saturation: -1 } })
    const name = muted("").layer("Tile logo name").resolved.text!.lines[0]!.runs[0]!
    expect(name.color).toBe(doom.resolveColor({ var: "text2" }, look.theme))
  })

  it("builds from the logo part only", () => {
    const tree = kitFor({ name: "Sample" }).part("logo-tile", { name: "Tile" })
    expect(tree.children?.map(({ name }) => name)).toEqual(["Tile logo"])
  })

  it("refuses a tile with no company, a picture that is not an asset hash and a ratio out of range, naming the field", () => {
    expect(refusal("logo-tile", { company: " " })).toMatchObject({ field: "company" })
    expect(refusal("logo-tile", { picture: "https://example.com/logo.png" })).toMatchObject({ field: "picture" })
    expect(refusal("logo-tile", { ratio: 40 })).toMatchObject({ field: "ratio" })
    expect(refusal("logo-tile", { align: "left" })).toMatchObject({ field: "align" })
  })
})

describe("the icon with text", () => {
  const detail = "Orders placed by 6 pm leave the same evening."
  const firstLine = (layer: { readonly box: doom.Box; readonly resolved: doom.Resolved }) => {
    const line = layer.resolved.text!.lines[0]!
    return { x: layer.box.x + line.x + line.w / 2, y: layer.box.y + line.y + line.h / 2, size: line.runs[0]!.size }
  }

  for (const look of looks)
    it(`draws above or beside, with or without an icon and a line, alone in ${look.label} with no layout problems`, () => {
      const none = style(look.id)!.icons === "none"
      for (const side of ["above", "beside"] as const)
        for (const align of ["center", "left"] as const)
          for (const icon of ["truck", ""])
            for (const line of [detail, ""])
              for (const emphasis of emphases) {
                const said = `${side} ${align} ${icon || "no icon"} ${line === "" ? "no line" : "line"} ${emphasis}`
                const drawn = drawnPart(
                  (kit) =>
                    kit.part(
                      "icon-with-text",
                      { name: "Item", icon, text: "Next-day delivery", detail: line, side, align, emphasis },
                      { sizing: { w: "fixed", h: "hug" }, box: { ...placed(320, 0).box } },
                    ),
                  look,
                )
                expect(drawn.problems, said).toEqual([])
                expect(drawn.icons, said).toHaveLength(icon !== "" && none ? 1 : 0)
                const item = drawn.layer("Item").box
                const label = firstLine(drawn.layer("Item label"))
                if (icon === "") {
                  expect(
                    drawn.layers.some(({ name }) => name.startsWith("Item icon")),
                    said,
                  ).toBe(false)
                  expect(drawn.layer("Item label").box.y, said).toBeCloseTo(item.y, 0)
                  continue
                }
                const badge = drawn.layer("Item icon").box
                if (side === "beside") {
                  expect(label.y, said).toBeGreaterThanOrEqual(badge.y)
                  expect(label.y, said).toBeLessThanOrEqual(badge.y + badge.h / 2)
                } else if (align === "center") {
                  expect(label.x, said).toBeCloseTo(middle(badge).x, 0)
                  if (line !== "") expect(firstLine(drawn.layer("Item detail")).x, said).toBeCloseTo(middle(badge).x, 0)
                } else expect(badge.x, said).toBeCloseTo(item.x, 0)
              }
    })

  it("sets the label between 18 and 36 px with every icon size 1.64 to 4.73 times it, as icon grids measure", () => {
    for (const look of looks)
      for (const size of iconSizes) {
        const drawn = drawnPart((kit) => kit.part("icon-with-text", { name: "Item", size }), look)
        const label = firstLine(drawn.layer("Item label")).size
        const ratio = drawn.layer("Item icon").box.h / label
        expect(label, look.label).toBeGreaterThanOrEqual(18)
        expect(label, look.label).toBeLessThanOrEqual(36)
        expect(ratio, `${look.label} ${size}`).toBeGreaterThanOrEqual(1.64)
        expect(ratio, `${look.label} ${size}`).toBeLessThanOrEqual(4.73)
      }
  })

  it("sets the label bold and the line under it no larger, in the muted text colour", () => {
    const drawn = drawnPart((kit) => kit.part("icon-with-text", { name: "Item", detail }), looks[0]!)
    const label = drawn.layer("Item label").resolved.text!.lines[0]!.runs[0]!
    const line = drawn.layer("Item detail").resolved.text!.lines[0]!.runs[0]!
    expect(label.bold).toBe(true)
    expect(line.bold).toBe(false)
    expect(line.size).toBeLessThanOrEqual(label.size)
    expect(line.color).toBe(doom.resolveColor({ var: "text2" }, looks[0]!.theme))
  })

  it("builds from the icon badge, header and caption parts only", () => {
    const tree = kitFor({ name: "Sample" }).part("icon-with-text", { name: "Item", detail })
    expect(tree.children?.map(({ name }) => name)).toEqual(["Item icon", "Item words"])
    expect(tree.children?.[1]?.children?.map(({ name }) => name)).toEqual(["Item label", "Item detail"])
  })

  it("refuses an icon that is not a Lucide name, an empty label and an unknown side, naming the field", () => {
    expect(refusal("icon-with-text", { icon: "Trending Up" })).toMatchObject({ field: "icon" })
    expect(refusal("icon-with-text", { text: " " })).toMatchObject({ field: "text" })
    expect(refusal("icon-with-text", { side: "below" })).toMatchObject({ field: "side" })
  })
})

describe("the video placeholder", () => {
  const frames = [
    { size: "small", w: 480, h: 270 },
    { size: "regular", w: 1152, h: 648 },
  ] as const

  for (const look of looks)
    it(`draws a poster with one play mark centred on it alone in ${look.label} with no layout problems`, () => {
      for (const { size, w, h } of frames)
        for (const poster of [photo, ""])
          for (const video of [clip, ""])
            for (const emphasis of emphases) {
              const said = `${size} ${poster === "" ? "no poster" : "poster"} ${video === "" ? "no video" : "video"} ${emphasis}`
              const drawn = drawnPart(
                (kit) => kit.part("video-placeholder", { name: "Clip", poster, video, size, emphasis }, placed(w, h)),
                look,
              )
              expect(drawn.problems, said).toEqual([])
              const frame = drawn.layer("Clip")
              const play = drawn.layer("Clip play").box
              expect(drawn.layer("Clip poster").box, said).toMatchObject({ x: frame.box.x, y: frame.box.y, w, h })
              expect(Math.abs(middle(play).x - middle(frame.box).x), said).toBeLessThanOrEqual(1)
              expect(Math.abs(middle(play).y - middle(frame.box).y), said).toBeLessThanOrEqual(1)
              const share = (play.h / h) * 100
              expect(share, said).toBeGreaterThanOrEqual(12)
              expect(share, said).toBeLessThanOrEqual(20)
              expect(play.w, said).toBe(play.h)
              expect(fillOf(drawn.layer("Clip poster").stored), said).toMatchObject(
                poster === "" ? { kind: "solid" } : { kind: "image", asset: poster, fit: "fill" },
              )
              expect(doom.propOf(frame.stored, "link"), said).toBe(video === "" ? undefined : video)
            }
    })

  it("marks the poster as a picture, so an empty one is reported as a missing image", () => {
    const drawn = drawnPart((kit) => kit.part("video-placeholder", { name: "Clip" }, placed(480, 270)), looks[0]!)
    expect(doom.propOf(drawn.layer("Clip poster").stored, "role")).toBe("picture")
  })

  it("draws the disc in the text colour, the accent when emphasised and muted text when muted, the arrow in the background colour", () => {
    for (const look of looks) {
      const ink = (name: doom.ColorVar) => doom.resolveColor({ var: name }, look.theme)
      for (const [emphasis, disc] of [
        ["default", "text"],
        ["emphasised", "accent1"],
        ["muted", "text2"],
      ] as const) {
        const drawn = drawnPart(
          (kit) => kit.part("video-placeholder", { name: "Clip", poster: photo, emphasis }, placed(480, 270)),
          look,
        )
        expect(drawn.layer("Clip play").resolved.fills[0], look.label).toMatchObject({ color: ink(disc) })
        expect(drawn.layer("Clip play glyph").resolved.fills[0], look.label).toMatchObject({ color: ink("background") })
        const greyed = fillOf(drawn.layer("Clip poster").stored)
        if (emphasis === "muted") expect(greyed).toMatchObject({ filters: { saturation: -1 } })
        else expect(greyed).not.toHaveProperty("filters")
      }
    }
  })

  it("points the arrow right with its weight centred on the disc, so it reads as play", () => {
    const tree = kitFor({ name: "Sample" }).part("video-placeholder", { name: "Clip" })
    const glyph = tree.children?.[1]?.children?.[0]
    const geometry = glyph?.props?.geometry
    const path = typeof geometry === "object" && geometry.kind === "path" && "d" in geometry ? geometry.d : undefined
    if (typeof path !== "string") throw new Error("the play glyph draws as a path")
    const corners = [...path.matchAll(/([\d.]+) ([\d.]+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }))
    expect(corners).toHaveLength(3)
    const [top, tip, bottom] = corners as [doom.Point, doom.Point, doom.Point]
    expect(top.x).toBe(bottom.x)
    expect(tip.x).toBeGreaterThan(top.x)
    expect(tip.y).toBeCloseTo((top.y + bottom.y) / 2)
    expect((top.x + tip.x + bottom.x) / 3).toBeCloseTo(0.5, 2)
    expect((top.y + tip.y + bottom.y) / 3).toBeCloseTo(0.5, 2)
  })

  it("refuses a clip address that is not https, and a poster that is not an asset hash, naming the field", () => {
    expect(refusal("video-placeholder", { video: "http://example.com/launch.mp4" })).toMatchObject({ field: "video" })
    expect(refusal("video-placeholder", { video: "launch.mp4" })).toMatchObject({ field: "video" })
    expect(refusal("video-placeholder", { video: `${clip}?${"a".repeat(2_000)}` })).toMatchObject({ field: "video" })
    expect(refusal("video-placeholder", { poster: "https://example.com/poster.jpg" })).toMatchObject({
      field: "poster",
    })
    expect(refusal("video-placeholder", { size: "large" })).toMatchObject({ field: "size" })
  })
})
