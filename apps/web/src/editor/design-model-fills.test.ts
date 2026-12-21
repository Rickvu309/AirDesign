import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import type { PanelControl } from "@/design/panel"
import { pictureCopy } from "@/copy/picture-copy"
import { nodeModel } from "./design-panel/index"
import { testTheme } from "@airdesign/doom/testing"
import { changeWrites } from "./design-panel/index"
import { landed } from "./testing/doom-fixtures"

const photo = doom.doomFromTree({
  theme: testTheme,
  slides: [
    {
      children: [
        {
          type: "shape",
          name: "photo",
          props: {
            box: { x: 500, y: 300, w: 200, h: 100, rotation: 0, flipH: false, flipV: false },
            geometry: { kind: "rect" },
            fills: [{ kind: "image", asset: "a".repeat(64), fit: "fit" }],
          },
        },
      ],
    },
  ],
})

const model = nodeModel({
  view: photo.doom,
  id: photo.ids.photo!,
  theme: testTheme,
  slides: photo.slides,
})

const controls: readonly PanelControl[] = model.sections.flatMap((section) => section.strips.flat())

describe("a picture's panel", () => {
  it("carries no icon search and no second block beside its fills", () => {
    expect(controls.some((control) => control.field === "source")).toBe(false)
    expect(model.sections.map((section) => section.trait)).not.toContain("image")
  })

  it("names the fit menu Fill mode, as Figma does", () => {
    const mode = controls.find((control) => control.trait === "image" && control.field === "mode")
    expect(mode?.label).toBe(pictureCopy.mode)
    expect(mode?.look.name.show).toBe("above")
  })
})

describe("a photo under a gradient scrim", () => {
  it("keeps the fill mode and recolor of the photo below the scrim", () => {
    const stacked = doom.doomFromTree({
      theme: testTheme,
      slides: [
        {
          children: [
            {
              type: "shape",
              name: "photo",
              props: {
                box: { x: 500, y: 300, w: 200, h: 100, rotation: 0, flipH: false, flipV: false },
                geometry: { kind: "rect" },
                fills: [
                  { kind: "image", asset: "a".repeat(64), fit: "fill" },
                  {
                    kind: "gradient",
                    shape: "linear",
                    angle: 90,
                    stops: [
                      { at: 0, color: { var: "text" } },
                      { at: 1, color: { var: "text" } },
                    ],
                    opacity: 0.6,
                  },
                ],
              },
            },
          ],
        },
      ],
    })
    const shown = nodeModel({ view: stacked.doom, id: stacked.ids.photo!, theme: testTheme, slides: stacked.slides })
      .sections.flatMap((section) => section.strips.flat())
      .filter((control) => control.trait === "image")
      .map((control) => control.field)
    expect(shown).toContain("mode")
    expect(shown).toContain("recolor")
  })
})

describe("a picture's recolor", () => {
  const recolor = () => controls.find((control) => control.trait === "image" && control.field === "recolor")!
  const after = (value: unknown) => {
    const context = {
      view: photo.doom,
      ids: [photo.ids.photo!],
      geometry: undefined as never,
      size: { w: 1920, h: 1080 },
      slides: photo.slides,
    }
    const view = landed(photo.doom, changeWrites(context, recolor(), value))
    return doom.propOf(view.nodes.get(photo.ids.photo!), "fills")
  }

  it("sits under Fill mode as one colour field that starts at None and can be removed", () => {
    expect(recolor().label).toBe(pictureCopy.recolor)
    expect(recolor().desc.kind).toBe("color")
    expect(recolor().reset).toBe(pictureCopy.removeRecolor)
    expect(recolor().value).toBeUndefined()
  })

  it("recolors the picture in a template colour and takes the recolor off again", () => {
    expect(after({ var: "text2" })).toEqual([
      { kind: "image", asset: "a".repeat(64), fit: "fit", recolor: { var: "text2" } },
    ])
    expect(after(null)).toEqual([{ kind: "image", asset: "a".repeat(64), fit: "fit" }])
  })
})
