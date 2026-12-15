import { type Hex, resolveColor, type Theme } from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { formats, styles, variablesOf } from "./index.js"
import { numberedSliceSeries } from "./parts/index.js"
import { ramps, rampSteps } from "./tree/index.js"
import { strongSteps } from "./tree/testing.js"

const outward = {
  sequential: [[1, 2, 3, 4, 5]],
  diverging: [
    [3, 2, 1],
    [3, 4, 5],
  ],
} as const

const nearestFromSurface = 1.5

const rampPairs = (prefix: string) =>
  ramps.flatMap((ramp) => {
    const step = (n: number) => `${prefix}.${ramp}.${String(n)}`
    const sides: readonly (readonly number[])[] = outward[ramp]
    return [
      [step(sides[0]![0]!), "color.surface.default", nearestFromSurface] as const,
      ...sides.flatMap((side) => side.slice(1).map((n, k) => [step(n), step(side[k]!), 1.3] as const)),
      ...rampSteps.map(
        (n) => [strongSteps[ramp].includes(n) ? "color.text.onEmphasis" : "color.text.default", step(n), 4.5] as const,
      ),
    ]
  })

const pairs: readonly (readonly [string, string, number])[] = [
  ["color.text.default", "color.surface.default", 4.5],
  ["color.text.default", "color.surface.raised", 4.5],
  ["color.text.muted", "color.surface.default", 4.5],
  ["color.text.muted", "color.surface.raised", 4.5],
  ["part.label.backdrop", "color.text.default", 4.5],
  ["color.text.muted", "part.label.backdrop", 4.5],
  ["color.text.onEmphasis", "color.emphasis", 4.5],
  ["color.status.positive", "color.surface.default", 3],
  ["color.status.negative", "color.surface.default", 3],
  ["color.status.total", "color.surface.default", 3],
  ["color.status.caution", "color.surface.default", 3],
  ["color.status.caution", "color.surface.raised", 3],
  ["color.text.onEmphasis", "color.status.caution", 3],
  ["color.status.neutral", "color.surface.default", 3],
  ["color.status.neutral", "color.surface.raised", 3],
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => [`color.series.${String(n)}`, "color.surface.default", 3] as const),
  ["color.series.muted", "color.surface.default", 1.5],
  ...rampPairs("color.ramp"),
  ...rampPairs("part.area"),
  ...rampPairs("part.heat-cell"),
  ...rampPairs("part.segment"),
  ...rampPairs("part.region"),
  ...numberedSliceSeries.map((series) => [`part.slice.series.${series}`, "color.text.onEmphasis", 4.5] as const),
  ["part.region.land", "color.surface.default", 1.5],
  ["part.marker-number.ink.muted", "color.surface.default", 4.5],
  ["part.worked-example.marker-number.ink.muted", "color.surface.default", 4.5],
  ["part.agenda.marker-number.ink.muted", "color.surface.default", 4.5],
  ["part.region.missing", "part.region.border", 1.2],
  ["part.region.border", "color.surface.default", 1.2],
  ["part.region.focus", "color.surface.default", 4.5],
  ["part.region.diverging.lower", "part.region.diverging.2", 1.3],
  ["part.region.diverging.1", "part.region.diverging.lower", 1.3],
  ["part.region.focus", "part.region.land", 3],
  ["part.bubble.map.fill", "color.surface.default", 3],
  ["part.bubble.map.edge", "color.surface.default", 3],
  ["part.bubble.map.edge", "part.region.land", 3],
  ["color.text.default", "part.region.land", 4.5],
  ["part.map-pin.ink", "part.map-pin.plate", 4.5],
  ["part.map-pin.plate", "part.map-pin.ink", 4.5],
  ["part.map-pin.mark", "part.map-pin.plate", 4.5],
  ["part.map-pin.quiet", "part.map-pin.plate", 4.5],
  ["part.heat-cell.edge", "color.surface.default", 1.2],
  ["color.ramp.empty", "color.surface.default", 4.5],
  ["part.heat-cell.empty", "color.surface.default", 4.5],
  ["color.rule", "color.surface.default", 1.2],
  ["part.empathy-map.divider", "color.surface.default", 1.2],
  ["part.journey-map.divider", "color.surface.default", 1.2],
  ["part.journey-map.divider", "color.surface.raised", 1.2],
  ["part.row.color", "color.surface.default", 1.2],
  ["part.rule.table.color", "color.surface.default", 1.2],
  ["part.point.muted", "color.surface.default", 1.5],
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
  ["part.status-mark.rating.ink", "color.surface.default", 3],
  ["part.status-mark.rating.ink", "color.surface.raised", 3],
  ["part.leader-line.photo.ink", "part.leader-line.photo.halo", 3],
  ["part.leader-line.photo.halo", "part.leader-line.photo.ink", 3],
  ["part.scale-bar.ink", "part.scale-bar.halo", 4.5],
  ["part.scale-bar.halo", "part.scale-bar.ink", 4.5],
  ["part.titled-box.outline", "color.surface.default", 1.2],
  ["part.device-frame.outline", "color.surface.default", 1.2],
  ["part.delta.good", "color.surface.default", 4.5],
  ["part.delta.good", "color.surface.raised", 4.5],
  ["part.delta.bad", "color.surface.default", 4.5],
  ["part.delta.bad", "color.surface.raised", 4.5],
  ["part.delta.neutral", "color.surface.default", 4.5],
  ["part.delta.neutral", "color.surface.raised", 4.5],
  ["part.logo.plate.ink", "part.logo.plate.fill", 4.5],
  ["part.logo.plate.fill", "part.logo.plate.ink", 4.5],
  ["part.logo.plate.inkMuted", "part.logo.plate.fill", 4.5],
  ["part.swimlane.rule", "color.surface.default", 1.2],
  ["part.step-line.color.emphasised", "color.surface.default", 3],
  ["part.video-placeholder.disc.default", "color.surface.raised", 3],
  ["part.video-placeholder.disc.emphasised", "color.surface.raised", 3],
  ["part.video-placeholder.disc.muted", "color.surface.raised", 3],
  ["part.video-placeholder.glyph", "part.video-placeholder.disc.default", 3],
  ["part.video-placeholder.glyph", "part.video-placeholder.disc.emphasised", 3],
  ["part.video-placeholder.glyph", "part.video-placeholder.disc.muted", 3],
  ["part.node.tile.path.symbol", "part.node.tile.path.fill", 4.5],
  ["part.node.tile.path.fill", "color.surface.default", 3],
  ["part.node.tile.ordinary.symbol", "part.node.tile.ordinary.fill", 4.5],
  ["part.node.tile.ordinary.fill", "color.surface.default", 1],
  ["part.node.tile.ordinary.stroke", "color.surface.default", 1.2],
  ["part.node.tile.offline.symbol", "color.surface.default", 3],
  ["part.node.tile.offline.fill", "color.surface.default", 1],
  ["part.node.tile.offline.stroke", "color.surface.default", 1.2],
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

  it.each(looks)("keeps the scale bar ink or halo visible on any image in $label", ({ theme, size }) => {
    const variables = variablesOf(theme, size)
    const ink = painted(variables["part.scale-bar.ink"], theme)
    const halo = painted(variables["part.scale-bar.halo"], theme)
    expect(Math.sqrt(contrast(ink, halo))).toBeGreaterThanOrEqual(4.5)
  })
})

const visions = {
  typical: [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  deuteranopia: [
    [0.367322, 0.860646, -0.227968],
    [0.280085, 0.672501, 0.047413],
    [-0.01182, 0.04294, 0.968881],
  ],
  protanopia: [
    [0.152286, 1.052583, -0.204868],
    [0.114503, 0.786281, 0.099216],
    [-0.003882, -0.048116, 1.051998],
  ],
} as const

function lab(hex: Hex, seen: readonly (readonly number[])[]): readonly [number, number, number] {
  const linear = [1, 3, 5].map((at) => channel(hex, at))
  const [r, g, b] = seen.map((row) =>
    Math.min(1, Math.max(0, row[0]! * linear[0]! + row[1]! * linear[1]! + row[2]! * linear[2]!)),
  )
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const x = f((0.4124 * r! + 0.3576 * g! + 0.1805 * b!) / 0.95047)
  const y = f(0.2126 * r! + 0.7152 * g! + 0.0722 * b!)
  const z = f((0.0193 * r! + 0.1192 * g! + 0.9505 * b!) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}

const apart = (one: Hex, two: Hex, seen: readonly (readonly number[])[] = visions.typical) =>
  Math.hypot(...lab(one, seen).map((value, k) => value - lab(two, seen)[k]!))

function sequentialSteps(lightness: readonly number[]) {
  const direction = Math.sign(lightness.at(-1)! - lightness[0]!)
  return lightness.slice(1).flatMap((next, i) => {
    const delta = (next - lightness[i]!) * direction
    return delta >= 8 ? [] : [`bins ${i + 1}–${i + 2}: ${delta.toFixed(2)} ΔL*`]
  })
}

describe("ramps and series colours", () => {
  it("rejects sequential ramps with a crowded, repeated or backwards step", () => {
    expect(sequentialSteps([0, 25, 50, 75, 100])).toEqual([])
    expect(sequentialSteps([100, 75, 50, 25, 0])).toEqual([])
    expect(sequentialSteps([0, 25, 26, 75, 100])).toEqual(["bins 2–3: 1.00 ΔL*"])
    expect(sequentialSteps([0, 25, 25, 75, 100])).toEqual(["bins 2–3: 0.00 ΔL*"])
    expect(sequentialSteps([0, 50, 25, 75, 100])).toEqual(["bins 2–3: -25.00 ΔL*"])
  })

  it.each(looks)(
    "keeps every sequential ramp monotonic with at least 8 ΔL* between bins in $label",
    ({ theme, size }) => {
      const variables = variablesOf(theme, size)
      const ramps = Object.keys(variables).filter((name) => name.endsWith(".sequential.1"))
      expect(ramps).toContain("color.ramp.sequential.1")
      const faults = ramps.flatMap((first) => {
        const prefix = first.slice(0, -1)
        const lightness = rampSteps.map(
          (step) => lab(painted(variables[`${prefix}${step}`], theme), visions.typical)[0],
        )
        return sequentialSteps(lightness).map((problem) => `${prefix} ${problem}`)
      })
      expect(faults).toEqual([])
    },
  )

  it.each(looks)("set each ramp step further from the surface than the one before it in $label", ({ theme, size }) => {
    const variables = variablesOf(theme, size)
    const surface = painted(variables["color.surface.default"], theme)
    const away = (ramp: string, n: number) =>
      contrast(painted(variables[`color.ramp.${ramp}.${String(n)}`], theme), surface)
    const backwards = ramps.flatMap((ramp) =>
      outward[ramp].flatMap((side) =>
        side.slice(1).flatMap((n, k) => (away(ramp, n) > away(ramp, side[k]!) ? [] : [`${ramp} ${String(n)}`])),
      ),
    )
    expect(backwards).toEqual([])
  })

  it.each(looks)(
    "keep the diverging ramp's two sides apart in every common colour vision in $label",
    ({ theme, size }) => {
      const variables = variablesOf(theme, size)
      const step = (n: number) => painted(variables[`color.ramp.diverging.${String(n)}`], theme)
      const close = Object.entries(visions).flatMap(([vision, seen]) => [
        ...(apart(step(1), step(5), seen) >= 40 ? [] : [`ends in ${vision}`]),
        ...(apart(step(2), step(4), seen) >= 20 ? [] : [`inner steps in ${vision}`]),
      ])
      expect(close).toEqual([])
    },
  )

  it.each(looks)("give series 7 to 10 a colour of their own in $label", ({ theme, size }) => {
    const variables = variablesOf(theme, size)
    const series = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => painted(variables[`color.series.${String(n)}`], theme))
    const close = series
      .slice(6)
      .flatMap((one, k) =>
        series.flatMap((two, j) =>
          j === k + 6 || apart(one, two) >= 15 ? [] : [`${String(k + 7)} near ${String(j + 1)}`],
        ),
      )
    expect(close).toEqual([])
  })
})
