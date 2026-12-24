import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { emphases } from "./tree/index.js"
import { kitFor } from "./parts/index.js"
import { iconSizes } from "./parts/testing.js"
import { iconProblems } from "./icon-problems.js"
import { style, styles, styleText } from "./variables/index.js"
import { drawnPart, looks } from "./testing/drawn-part.js"
import { problemsWithoutIcons, withoutIcons } from "./testing/icons.js"
import { variablesOf } from "./variables/index.js"

const refusal = (name: string, props: Readonly<Record<string, unknown>>) => {
  try {
    kitFor({ name: "Sample" }).part(name, props)
  } catch (error) {
    return error as Error & { field?: string }
  }
  throw new Error(`${name} drew ${JSON.stringify(props)}`)
}

describe("the icon badge", () => {
  for (const look of looks)
    it(`draws every size, shape and emphasis alone in ${look.label} with no layout problems`, () => {
      const variables = variablesOf(look.theme, look.format.size)
      const none = style(look.id)!.icons === "none"
      for (const size of iconSizes)
        for (const shape of ["circle", "square"] as const)
          for (const emphasis of emphases) {
            const drawn = drawnPart(
              (kit) => kit.part("icon-badge", { name: "Badge", icon: "users", size, shape, emphasis }),
              look,
            )
            expect(drawn.problems, `${size} ${shape} ${emphasis}`).toEqual([])
            const side = variables[`sizing.icon.${size}`]
            const inset = Number(variables[`part.icon-badge.inset.${size}`])
            expect(drawn.layer("Badge").box).toMatchObject({ w: side, h: side })
            expect(drawn.layer("Badge glyph").box).toMatchObject({ w: Number(side) - inset * 2 })
            expect(drawn.layer("Badge glyph").resolved.stroke?.weight).toBe(variables["stroke.icon"])
            expect(drawn.icons).toHaveLength(none ? 1 : 0)
          }
    })

  it("draws the glyph inside the badge at half its side, on one icon stroke per style", () => {
    const technical = variablesOf(style("technical")!.theme, { w: 1920, h: 1080, product: "deck" })
    const neutral = variablesOf(style("neutral")!.theme, { w: 1920, h: 1080, product: "deck" })
    expect([technical["stroke.icon"], neutral["stroke.icon"]]).toEqual([2, 3])
    for (const size of iconSizes) {
      const side = Number(neutral[`sizing.icon.${size}`])
      expect(side - Number(neutral[`part.icon-badge.inset.${size}`]) * 2).toBe(side / 2)
    }
  })

  it("refuses an icon name that is empty or not a Lucide name, naming the field", () => {
    expect(refusal("icon-badge", { icon: "" })).toMatchObject({ field: "icon" })
    expect(refusal("icon-badge", { icon: "Trending Up" })).toMatchObject({ field: "icon" })
    expect(kitFor({ name: "Sample" }).part("icon-badge", { icon: "lucide/trending-up" })).toMatchObject({
      children: [{ props: { geometry: { kind: "icon", name: "lucide/trending-up" } } }],
    })
  })
})

describe("the marker number", () => {
  for (const look of looks)
    it(`draws one and two digits in every emphasis alone in ${look.label} with no problems`, () => {
      for (const number of [1, 7, 99])
        for (const emphasis of emphases) {
          const drawn = drawnPart((kit) => kit.part("marker-number", { name: "Step", number, emphasis }), look)
          expect(drawn.problems, `${String(number)} ${emphasis}`).toEqual([])
          expect(drawn.layer("Step").box).toMatchObject({ w: 40, h: 40 })
          expect(doom.propOf(drawn.layer("Step").stored, "text")?.chars).toBe(String(number))
        }
    })

  it("sizes the marker 1.4 to 1.7 times a label or body2 step label, and the large one 1.4 to 1.7 times body2, as how-it-works steps measure", () => {
    for (const { theme } of styles) {
      const variables = variablesOf(theme, { w: 1920, h: 1080, product: "deck" })
      const size = Number(variables["part.marker-number.size"])
      const large = Number(variables["part.marker-number.size.large"])
      for (const [marker, label] of [
        [size, theme.textStyles.label.size],
        [size, theme.textStyles.body2.size],
        [large, theme.textStyles.body2.size],
      ] as const) {
        expect(marker / label).toBeGreaterThanOrEqual(1.4)
        expect(marker / label).toBeLessThanOrEqual(1.7)
      }
    }
  })

  it("draws the large marker at the marker sizing, 44 px", () => {
    const drawn = drawnPart((kit) => kit.part("marker-number", { name: "Step", number: 4, size: "large" }), looks[0]!)
    expect(drawn.problems).toEqual([])
    expect(drawn.layer("Step").box).toMatchObject({ w: 44, h: 44 })
  })

  it("refuses a number that is not a whole number from 1 to 99", () => {
    for (const number of [0, 100, 1.5, "3"])
      expect(refusal("marker-number", { number })).toMatchObject({ field: "number" })
  })
})

describe("icons and the style's icon policy", () => {
  const slideWith = (theme: doom.Theme, hidden = false) => {
    const grown = doom.doomFromTree({
      theme,
      slides: [
        {
          children: [
            {
              type: "frame",
              name: "Group",
              props: {},
              children: [
                { type: "shape", name: "Star", props: { hidden, geometry: { kind: "icon", name: "lucide/star" } } },
              ],
            },
          ],
        },
      ],
    })
    return { doom: grown.doom, slides: grown.slides, star: grown.ids.Star! }
  }

  it("gives every style and mode one policy: none in consulting, editorial and house, functional in the rest", () => {
    expect(Object.fromEntries(styles.map(({ id, icons }) => [id, icons]))).toEqual({
      clinical: "functional",
      consulting: "none",
      editorial: "none",
      house: "none",
      midnight: "functional",
      neutral: "functional",
      technical: "functional",
    })
  })

  it("says the same policy in each style's guide: no icons at all, or no decorative icons", () => {
    for (const { id, icons } of styles) {
      const refused = styleText(id)!
        .markdown.split("\n")
        .find((line) => line.startsWith("- Not allowed:"))!
      expect(/(?<!decorative )icons/.test(refused), id).toBe(icons === "none")
      expect(refused.includes("decorative icons"), id).toBe(icons === "functional")
    }
  })

  it("reports an icon in a style whose policy is none, nested or not, and leaves a hidden one alone", () => {
    const consulting = slideWith(style("consulting")!.theme)
    expect(iconProblems(consulting.doom, consulting.slides)).toEqual([
      { node: consulting.star, code: "icon-off-style", style: "Consulting" },
    ])
    const hidden = slideWith(style("consulting")!.theme, true)
    expect(iconProblems(hidden.doom, hidden.slides)).toEqual([])
    for (const id of ["neutral", "technical", "midnight"]) {
      const allowed = slideWith(style(id)!.theme)
      expect(iconProblems(allowed.doom, allowed.slides)).toEqual([])
    }
  })

  it("reads the policy of the style a customised theme was made from", () => {
    const { theme } = style("editorial")!
    const recoloured = slideWith({
      ...theme,
      colors: { ...theme.colors, accent1: style("neutral")!.theme.colors.accent1 },
    })
    expect(iconProblems(recoloured.doom, recoloured.slides)).toMatchObject([{ style: "Editorial" }])
  })
})

describe("a block drawn without its icons", () => {
  it("clears every icon field, however deep, and keeps the rest", () => {
    expect(withoutIcons({ icon: "users", items: [{ icon: "clock", label: "Wait" }], focus: "Wait", count: 3 })).toEqual(
      { icon: "", items: [{ icon: "", label: "Wait" }], focus: "Wait", count: 3 },
    )
  })

  it("lists nothing for a block that draws well in every style and format", () => {
    expect(problemsWithoutIcons("kpi", {})).toEqual([])
  })
})
