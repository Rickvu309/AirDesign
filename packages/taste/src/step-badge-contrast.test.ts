import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"
import { block } from "./catalog/index.js"
import { styles } from "./variables/index.js"
import { sampleOf } from "./testing/samples.js"
import { formats } from "./variables/index.js"

const { size } = formats[0]!
const minimum = 3

const channel = (hex: string, at: number) => {
  const share = Number.parseInt(hex.slice(at, at + 2), 16) / 255
  return share <= 0.03928 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4
}
const luminance = (hex: string) => 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5)
const contrast = (one: string, two: string) => {
  const [light, dark] = [luminance(one), luminance(two)].sort((a, b) => b - a)
  return (light! + 0.05) / (dark! + 0.05)
}

function badges(name: string, theme: (typeof styles)[number]["theme"]) {
  const tree = block(name, sampleOf(name), { theme, size })
  const { doom: fold } = doom.doomFromTree({ theme, size, slides: [{ children: [tree] }] })
  return [...fold.nodes.values()]
    .filter((node) => /^(?:Route step \d+|Step \d+ number)$/u.test(String(doom.propOf(node, "name"))))
    .map((node) => {
      const paint = doom.propOf(node, "fills")?.[0]
      const fill = doom.readColor(paint?.kind === "solid" ? paint.color : undefined)
      const ink = doom.readColor(doom.propOf(node, "text")?.spans[0]?.color)
      return contrast(doom.resolveColor(ink!, theme), doom.resolveColor(fill!, theme))
    })
}

describe("numbered step badges", () => {
  for (const { id, theme } of styles)
    for (const name of ["auth-flow", "dynamic-view"])
      it(`keep their numerals at ${String(minimum)}:1 or more on the badge in ${name} in ${id}`, () => {
        const ratios = badges(name, theme)
        expect(ratios.length).toBeGreaterThan(0)
        for (const ratio of ratios) expect(ratio).toBeGreaterThanOrEqual(minimum)
      })
})
