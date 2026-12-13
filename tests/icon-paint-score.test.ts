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
const navy = [36, 79, 159] as const
const fainterNavy = [25, 50, 98] as const
const jpegGrey = [53, 74, 121] as const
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

  it("names a symbol that paints one tone where its own colours paint three, and passes one that keeps two or gives a two-colour icon's plate to the ground", () => {
    const left = (x: number, y: number) => x >= 10 && x < 40 && y >= 30 && y < 70
    const right = (x: number, y: number) => x >= 60 && x < 90 && y >= 30 && y < 70
    const green = [52, 168, 83] as const
    const original = (x: number) => (x < 20 ? orange : x < 30 ? blue : green)
    const pair = (
      own: (x: number) => readonly [number, number, number],
      tinted: (x: number) => readonly [number, number, number],
    ) => page((x, y) => (left(x, y) ? own(x) : right(x, y) ? tinted(x) : dark))
    const twoUp: IconPage = {
      background: dark,
      icons: [
        {
          name: "icon in accent1",
          box: { x: 0.6, y: 0.3, w: 0.3, h: 0.4 },
          want: [navy],
          lighter: true,
          original: { x: 0.1, y: 0.3, w: 0.3, h: 0.4 },
        },
      ],
    }
    expect(
      iconFaults(
        "canvas",
        pair(original, () => navy),
        twoUp,
      ),
    ).toEqual(["canvas: icon in accent1 paints 1 tone where its own colours paint 3"])
    expect(
      iconFaults(
        "canvas",
        pair(original, (x) => (x < 75 ? navy : fainterNavy)),
        twoUp,
      ),
    ).toEqual([])
    expect(
      iconFaults(
        "canvas",
        pair(
          (x) => (x < 25 ? orange : blue),
          () => navy,
        ),
        twoUp,
      ),
    ).toEqual([])
  })

  it("does not count the edge between a colour and the background as a shape of its own", () => {
    const edge = [(blue[0] + dark[0]) / 2, (blue[1] + dark[1]) / 2, (blue[2] + dark[2]) / 2] as const
    const picture = page((x, y) =>
      x >= 10 && x < 40 && y >= 30 && y < 70
        ? x < 34
          ? blue
          : edge
        : x >= 60 && x < 90 && y >= 30 && y < 70
          ? navy
          : dark,
    )
    const twoUp: IconPage = {
      background: dark,
      icons: [
        {
          name: "icon in accent1",
          box: { x: 0.6, y: 0.3, w: 0.3, h: 0.4 },
          want: [navy],
          lighter: true,
          original: { x: 0.1, y: 0.3, w: 0.3, h: 0.4 },
        },
      ],
    }
    expect(iconFaults("canvas", picture, twoUp)).toEqual([])
  })

  it("lets a lossy screenshot stray further from the wanted colour", () => {
    const picture = page((x, y) => (inBox(x, y) ? jpegGrey : dark))
    const icon = { name: "icon", box, want: [navy] }
    expect(iconFaults("agent screenshot", picture, { background: dark, icons: [icon] })).toEqual([
      "agent screenshot: icon paints rgb(53 74 121), not rgb(36 79 159) (off 42)",
    ])
    expect(iconFaults("agent screenshot", picture, { background: dark, icons: [{ ...icon, reach: 56 }] })).toEqual([])
  })

  it("takes a fainter part of the wanted colour over the ground only when the icon allows it", () => {
    const picture = page((x, y) => (inBox(x, y) ? fainterNavy : dark))
    expect(
      iconFaults("PDF", picture, { background: dark, icons: [{ name: "icon", box, want: [navy], lighter: true }] }),
    ).toEqual([])
    expect(iconFaults("PDF", picture, want([navy]))).toEqual([
      "PDF: icon paints rgb(25 50 98), not rgb(36 79 159) (off 68)",
    ])
  })
})
