import { type Hex, resolveColor, type Theme } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { formats, styles, variablesOf } from "./index.js"

const pairs: readonly (readonly [string, string, number])[] = [
  ["color.text.default", "color.surface.default", 4.5],
  ["color.text.default", "color.surface.raised", 4.5],
  ["color.text.muted", "color.surface.default", 4.5],
  ["color.text.muted", "color.surface.raised", 4.5],
  ["color.text.onEmphasis", "color.emphasis", 4.5],
  ["color.status.positive", "color.surface.default", 3],
  ["color.status.negative", "color.surface.default", 3],
  ["color.status.total", "color.surface.default", 3],
  ["color.status.caution", "color.surface.default", 3],
  ["color.status.caution", "color.surface.raised", 3],
  ["color.text.onEmphasis", "color.status.caution", 3],
  ["color.status.neutral", "color.surface.default", 3],
  ["color.status.neutral", "color.surface.raised", 3],
  ...[1, 2, 3, 4, 5, 6].map((n) => [`color.series.${String(n)}`, "color.surface.default", 3] as const),
  ["color.series.muted", "color.surface.default", 1.5],
  ["color.rule", "color.surface.default", 1.2],
  ["part.row.color", "color.surface.default", 1.2],
  ["part.status-mark.positive", "color.surface.default", 3],
  ["part.status-mark.positive", "color.surface.raised", 3],
  ["part.status-mark.caution", "color.surface.default", 3],
  ["part.status-mark.caution", "color.surface.raised", 3],
  ["part.status-mark.negative", "color.surface.default", 3],
  ["part.status-mark.negative", "color.surface.raised", 3],
  ["part.status-mark.neutral", "color.surface.default", 3],
  ["part.status-mark.neutral", "color.surface.raised", 3],
  ["part.status-mark.glyph", "part.status-mark.positive", 3],
  ["part.status-mark.glyph", "part.status-mark.caution", 3],
  ["part.status-mark.glyph", "part.status-mark.negative", 3],
  ["part.status-mark.glyph", "part.status-mark.neutral", 3],
  ["part.tick-box.open", "color.surface.default", 3],
  ["part.tick-box.marked", "color.surface.default", 3],
  ["part.tick-box.lit", "color.surface.default", 3],
  ["part.rating.ink", "color.surface.default", 3],
  ["part.rating.ink", "color.surface.raised", 3],
  ["part.titled-box.outline", "color.surface.default", 1.2],
  ["part.device-frame.outline", "color.surface.default", 1.2],
  ["part.delta.good", "color.surface.default", 4.5],
  ["part.delta.good", "color.surface.raised", 4.5],
  ["part.delta.bad", "color.surface.default", 4.5],
  ["part.delta.bad", "color.surface.raised", 4.5],
  ["part.delta.neutral", "color.surface.default", 4.5],
  ["part.delta.neutral", "color.surface.raised", 4.5],
  ["part.quote.rule", "color.surface.default", 1.2],
]

const channel = (hex: Hex, at: number) => {
  const srgb = Number.parseInt(hex.slice(at, at + 2), 16) / 255
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4
}
const luminance = (hex: Hex) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5)
const contrast = (one: Hex, two: Hex) => {
  const [dark, light] = [luminance(one), luminance(two)].sort((a, b) => a - b)
  return (light! + 0.05) / (dark! + 0.05)
}

function painted(word: unknown, theme: Theme): Hex {
  if (typeof word === "string" && word.startsWith("#")) return word as Hex
  const [, name, step] = /^([a-z0-9]+)([+-]\d+)?$/i.exec(String(word)) ?? []
  const color = step === undefined ? { var: name } : { var: name, tint: Number(step) / 100 }
  return resolveColor(color as Parameters<typeof resolveColor>[0], theme)
}

const looks = styles.flatMap((style) =>
  [
    { label: style.id, theme: style.theme },
    ...style.variants.map((variant) => ({ label: `${style.id} ${variant.name}`, theme: variant.theme })),
  ].flatMap((look) =>
    formats.map((format) => ({
      label: `${look.label} ${format.name}`,
      theme: look.theme,
      size: { w: format.variables["layout.slide.w"] as number, h: format.variables["layout.slide.h"] as number },
    })),
  ),
)

describe("role colours", () => {
  it("checks every theme colour a part setting holds against the surface it sits on", () => {
    const variables = variablesOf(styles[0]!.theme, { w: 1920, h: 1080 })
    const partColours = Object.keys(variables).filter(
      (name) => name.startsWith("part.") && typeof variables[name] === "string",
    )
    expect(partColours.filter((name) => !pairs.some(([ink]) => ink === name))).toEqual([])
  })

  it.each(looks)("keep every role pair readable in $label", ({ theme, size }) => {
    const variables = variablesOf(theme, size)
    const short = pairs.flatMap(([ink, ground, least]) => {
      const ratio = contrast(painted(variables[ink], theme), painted(variables[ground], theme))
      return ratio >= least ? [] : [`${ink} on ${ground}: ${ratio.toFixed(2)} under ${String(least)}`]
    })
    expect(short).toEqual([])
  })
})
