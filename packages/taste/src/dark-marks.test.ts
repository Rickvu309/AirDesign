import * as doom from "@airdesign/doom"
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { block } from "./catalog/index.js"
import { darkMarks } from "./families/rows/testing.js"
import { styles } from "./variables/index.js"
import { formats } from "./variables/index.js"

const wcagNonTextContrast = 3
const measure = doom.measureWith({})
const wide = formats.find(({ name }) => name === "wide")!.size
type Rgb = readonly number[]

const channels = (hex: string): Rgb => {
  const full = hex.length === 4 ? `#${[...hex.slice(1)].map((c) => c + c).join("")}` : hex
  return [1, 3, 5].map((at) => Number.parseInt(full.slice(at, at + 2), 16))
}
const linear = (part: number) => {
  const share = part / 255
  return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
}
const luminance = ([r, g, b]: Rgb) => 0.2126 * linear(r!) + 0.7152 * linear(g!) + 0.0722 * linear(b!)
const contrast = (one: Rgb, two: Rgb) => {
  const [light, dark] = [luminance(one), luminance(two)].sort((a, b) => b - a)
  return (light! + 0.05) / (dark! + 0.05)
}
const coat = (back: Rgb, paints: readonly doom.ResolvedPaint[]): Rgb =>
  paints.reduce<Rgb>((under, paint) => {
    if (paint.kind !== "solid") return under
    const top = channels(paint.color)
    return under.map((part, at) => part + (top[at]! - part) * paint.opacity)
  }, back)

const packs = ["aws", "azure", "gcp", "k8s", "tech"].map((pack) => {
  const icons = JSON.parse(
    readFileSync(new URL(`../../render/src/icon-packs/${pack}.json`, import.meta.url), "utf8"),
  ) as Record<string, unknown>
  return [pack, icons] as const
})
const inksOf = (drawing: unknown) => [...new Set(JSON.stringify(drawing).match(/#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b/g))]
const inks = new Map(
  packs.flatMap(([pack, icons]) =>
    Object.entries(icons).map(([name, drawing]) => [`${pack}/${name}`, inksOf(drawing)]),
  ),
)
const best = (icon: string, card: Rgb) => Math.max(...inks.get(icon)!.map((ink) => contrast(channels(ink), card)))

type Mark = { readonly icon: string; readonly card: Rgb; readonly ink: Rgb | null }

function marks(name: string, theme: (typeof styles)[number]["theme"], props = {}) {
  const tree = block(name, props, { theme, size: wide })
  const grown = doom.doomFromTree({ theme, size: wide, slides: [{ children: [tree] }] })
  const layers = doom.resolveSlide(grown.doom, grown.slides[0]!, measure)
  const found: Mark[] = []
  const walk = (layer: doom.Resolved, back: Rgb) => {
    const here = coat(back, layer.fills)
    const geometry = layer.geometry
    if (geometry?.kind === "icon" && !geometry.name.startsWith("lucide/")) {
      const stroke = layer.strokes[0]
      found.push({ icon: geometry.name, card: back, ink: stroke?.kind === "solid" ? channels(stroke.color) : null })
    }
    for (const child of layer.children) walk(child, here)
  }
  for (const layer of layers) walk(layer, channels(theme.colors.background))
  return found
}

const dark = styles.filter(({ theme }) => luminance(channels(theme.colors.background)) < 0.18)

describe("dark marks", () => {
  it("names exactly the pack marks under 3:1 on every dark style's cards", () => {
    expect(dark.map(({ id }) => id)).toEqual(["midnight"])
    for (const { theme } of dark) {
      const cards = new Set(
        marks("microservices-map", theme)
          .filter(({ ink }) => ink === null)
          .map(({ card }) => card.join()),
      )
      expect(cards.size).toBe(2)
      const failing = [...cards].flatMap((card) =>
        [...inks.keys()].filter(
          (icon) => inks.get(icon)!.length > 0 && best(icon, card.split(",").map(Number)) < wcagNonTextContrast,
        ),
      )
      expect([...new Set(failing)].sort()).toEqual([...darkMarks].sort())
    }
  })

  it.each(styles.map(({ id, theme }) => [id, theme] as const))(
    "plates each dark mark to at least 3:1 and leaves the others in their vendor inks in %s",
    (id, theme) => {
      for (const name of ["system-landscape", "microservices-map", "container-view", "component-view"]) {
        const drawn = marks(name, theme)
        const lines = drawn.map(({ icon, card, ink }) => {
          const ratio = ink === null ? best(icon, card) : contrast(ink, card)
          return `${name} ${id} ${icon} ${ink === null ? "vendor" : "plated"} ${ratio.toFixed(2)}`
        })
        if (process.env.PRINT_MARKS) console.log(lines.join("\n"))
        const plated = drawn.filter(({ ink }) => ink !== null)
        const isDark = dark.some((style) => style.id === id)
        for (const { icon, card, ink } of plated) {
          expect(isDark && darkMarks.has(icon)).toBe(true)
          expect(contrast(ink!, card)).toBeGreaterThanOrEqual(wcagNonTextContrast)
        }
        if (isDark)
          for (const { icon, card } of drawn.filter(({ ink }) => ink === null)) {
            const coveredBy = plated.find((mark) => mark.icon === icon)
            expect(coveredBy !== undefined || best(icon, card) >= wcagNonTextContrast).toBe(true)
          }
      }
    },
  )
})
