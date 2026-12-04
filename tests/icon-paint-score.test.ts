import { describe, expect, it } from "vitest"
import { iconFaults, iconPaint, type IconPage } from "./browser/icon-paint-score"

const size = 100
const page = (color: (x: number, y: number) => readonly [number, number, number]) => {
  const data = new Uint8Array(size * size * 4)
  for (let y = 0; y < size; y += 1)
    for (let x = 0; x < size; x += 1) data.set([...color(x, y), 255], (y * size + x) * 4)
  return { width: size, height: size, data }
}
const dark = [14, 22, 38] as const
const box = { x: 0.2, y: 0.2, w: 0.6, h: 0.6 }
const inBox = (x: number, y: number) => x >= 30 && x < 70 && y >= 30 && y < 70
const orange = [237, 113, 0] as const
const blue = [66, 133, 244] as const
const want = (colors: IconPage["icons"][number]["want"]): IconPage => ({
  background: dark,
  icons: [{ name: "icon", box, want: colors }],
})

describe("icon paint measures", () => {
  it("calls a box with nothing but background blank", () => {
    expect(
      iconFaults(
        "PDF",
        page(() => dark),
        want([orange]),
      ),
    ).toEqual(["PDF: icon paints blank (0.0% ink)"])
  })

  it("passes a box whose main colour is one of the icon's own", () => {
    const picture = page((x, y) => (inBox(x, y) ? [237, 113, 0] : dark))
    expect(iconFaults("PDF", picture, want([blue, orange]))).toEqual([])
  })

  it("names a box painted in the wrong colour", () => {
    const picture = page((x, y) => (inBox(x, y) ? [36, 79, 159] : dark))
    expect(iconFaults("PDF", picture, want([orange]))).toEqual([
      "PDF: icon paints rgb(36 79 159), not rgb(237 113 0) (off 259)",
    ])
  })

  it("reads a black mark on a dark slide, and lets clear colour outweigh noise near the background", () => {
    expect(
      iconPaint(
        page((x, y) => (inBox(x, y) ? [26, 25, 25] : dark)),
        box,
        dark,
      ).dominant,
    ).toEqual([26, 25, 25])
    const noisy = page((x, y) => (inBox(x, y) && x < 40 ? [66, 133, 244] : x % 2 === 0 ? [6, 24, 25] : dark))
    expect(iconPaint(noisy, box, dark).dominant).toEqual([66, 133, 244])
  })
})
