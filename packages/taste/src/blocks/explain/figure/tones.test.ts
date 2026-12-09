import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import { formats, styles } from "../../../variables/index.js"
import { viseParts, viseScene } from "./sample.js"

const leastStep = 2.5

const lightness = (hex: doom.Hex) => {
  const [r, g, b] = doom.channels(hex).map((part) => {
    const value = part / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  const y = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  return y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : (24389 / 27) * y
}

type Fill = { readonly kind: string; readonly color: doom.Color; readonly opacity?: number }

const over = (under: doom.Hex, fills: readonly Fill[], theme: doom.Theme) =>
  fills.reduce<doom.Hex>((below, { color, opacity = 1 }) => {
    const [a, b] = [doom.channels(below), doom.channels(doom.resolveColor(color, theme))]
    return `#${a
      .map((part, at) =>
        Math.round(part + (b[at]! - part) * opacity)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}` as doom.Hex
  }, under)

const looks = styles.flatMap(({ id, theme, variants }) =>
  [
    { name: id, theme },
    ...variants.map((variant) => ({ name: `${id} ${variant.name}`, theme: variant.theme })),
  ].flatMap((look) => formats.map((format) => ({ ...look, name: `${look.name}, ${format.name}`, size: format.size }))),
)

const solids = viseParts.filter((part) => !("on" in part))

function facesOf({ theme, size }: (typeof looks)[number]) {
  const ground = theme.colors.background as doom.Hex
  const layers: { readonly name: string; readonly fills: readonly Fill[] }[] = []
  const walk = (node: doom.TreeNode) => {
    const props = node.props as { readonly fills?: readonly Fill[] } | undefined
    if (node.name !== undefined && props?.fills !== undefined && props.fills.length > 0)
      layers.push({ name: node.name, fills: props.fills })
    node.children?.forEach(walk)
  }
  walk(block("figure", viseScene, { theme, size }))
  const named = (name: string, layer: string) => layer === name || layer.startsWith(`${name} (`)
  return solids.map((part) => {
    const body = layers.find((layer) => named(part.name, layer.name))
    const top = over(ground, body?.fills ?? [], theme)
    const sides = layers
      .filter((layer) => named(`${part.name} shade`, layer.name))
      .map((layer) => over(top, layer.fills, theme))
    return { name: part.name, lit: part.tone === "lit", ground, top, sides }
  })
}

describe("a figure's face tones", () => {
  it("covers every style, variant and format", () => {
    expect(looks).toHaveLength(32)
  })

  for (const look of looks)
    it(`lights every part from above, each face a step from the next and from the ground, in ${look.name}`, () => {
      const parts = facesOf(look)
      expect(parts.filter(({ sides }) => sides.length >= 3).length).toBeGreaterThan(3)
      for (const { name: part, lit, ground, top, sides } of parts) {
        const ladder = [...sides, top].map(lightness)
        const steps = ladder.slice(1).map((tone, at) => tone - ladder[at]!)
        expect(Math.min(...steps), `${part}: darkest side up to top`).toBeGreaterThan(lit ? 0 : leastStep)
        for (const side of sides)
          expect(Math.abs(lightness(side) - lightness(ground)), `${part}: side ${side} on ${ground}`).toBeGreaterThan(
            leastStep,
          )
        if (top !== ground)
          expect(Math.abs(lightness(top) - lightness(ground)), `${part}: top ${top} on ${ground}`).toBeGreaterThan(
            leastStep,
          )
      }
    })
})
