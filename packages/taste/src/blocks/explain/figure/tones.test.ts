import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block } from "../../../catalog/index.js"
import { formats, styles, variablesOf } from "../../../variables/index.js"
import { viseScene } from "./sample.js"

const leastStep = 2.5

const lightness = (hex: string) => {
  const [r, g, b] = doom.channels(hex as doom.Hex).map((part) => {
    const value = part / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  const y = 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
  return y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : (24389 / 27) * y
}

const mixed = (ground: string, ink: string, share: number) => {
  const [a, b] = [doom.channels(ground as doom.Hex), doom.channels(ink as doom.Hex)]
  return lightness(
    `#${a
      .map((part, at) =>
        Math.round(part + (b[at]! - part) * share)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("")}`,
  )
}

const looks = styles.flatMap(({ id, theme, variants }) =>
  [
    { name: id, theme },
    ...variants.map((variant) => ({ name: `${id} ${variant.name}`, theme: variant.theme })),
  ].flatMap((look) => formats.map((format) => ({ ...look, name: `${look.name}, ${format.name}`, size: format.size }))),
)

describe("a figure's face tones", () => {
  it("covers every style, variant and format", () => {
    expect(looks).toHaveLength(30)
  })

  for (const { name, theme, size } of looks)
    it(`steps at least ${String(leastStep)} in lightness from top to each side to shade in ${name}`, () => {
      const variables = variablesOf(theme, size)
      const shares = [3, 2, 1, 0].map((at) => Number(variables[`opacity.figure.shade.${String(at)}`]))
      const { background, text } = theme.colors
      const tones = [lightness(background), ...shares.map((share) => mixed(background, text, share))]
      const steps = tones.slice(1).map((tone, at) => Math.abs(tone - tones[at]!))
      expect(Math.min(...steps)).toBeGreaterThanOrEqual(leastStep)
      const fills = new Set<string>()
      const walk = (node: doom.TreeNode) => {
        const props = node.props as { readonly fills?: readonly unknown[] } | undefined
        if (node.name?.endsWith(" shade") === true && !node.name.startsWith("Lead screw"))
          fills.add(JSON.stringify(props?.fills))
        node.children?.forEach(walk)
      }
      walk(block("figure", viseScene, { theme, size }))
      const drawn = [...fills].map((each) => JSON.parse(each) as readonly { color: unknown; opacity: number }[])
      expect(drawn.length).toBeGreaterThan(0)
      for (const [fill] of drawn) {
        expect(fill!.color).toEqual({ var: "text" })
        expect(shares).toContain(fill!.opacity)
      }
    })
})
