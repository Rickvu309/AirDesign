import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { accentBars } from "./accent-bars.js"
import { styles } from "./variables/index.js"

const { theme } = styles.find((style) => style.id === "consulting")!
const size = { w: 1920, h: 1080 }

const barsAcross = (accentOpacity: number) => {
  const box = { x: 0, y: 0, w: 1920, h: 8, rotation: 0, flipH: false, flipV: false }
  const stops = [
    { at: 0, color: { var: "text2" } },
    { at: 1, color: { var: "accent1" }, opacity: accentOpacity },
  ] as const
  const bar: doom.TreeNode = {
    type: "shape",
    name: "Bar",
    props: { box, geometry: { kind: "rect" }, fills: [{ kind: "gradient", shape: "linear", angle: 0, stops }] },
  }
  const { doom: fold, slides } = doom.doomFromTree({ theme, size, slides: [{ children: [bar] }] })
  return accentBars(doom.resolveSlide(fold, slides[0]!, doom.measureWith({})), theme, size).length
}

it("counts a gradient's accent colour only when its stop can be seen", () => {
  expect(barsAcross(1)).toBe(1)
  expect(barsAcross(0)).toBe(0)
})
