import type { Paint } from "../shapes/index.js"
import {
  around,
  bend,
  choice,
  fine,
  flag,
  heavy,
  lines,
  mid,
  oval,
  poly,
  prop,
  pts,
  rect,
  rounded,
  seed,
  spread,
  swell,
  type Pen,
  type Point,
} from "./ink.js"

const writing = (p: Pen, x: number, y: number, width: number, rows: number, gap: number) =>
  spread(rows, (i) => {
    const length = width * (i === rows - 1 ? 0.45 : 0.75 + p.random() * 0.25)
    return poly(
      Array.from({ length: Math.max(3, Math.round(length / 3.2)) }, (_, k): Point => [
        x + k * 3.2,
        y + i * gap + Math.sin(k * 2.1 + i * 1.3) * 1.2 - (k % 3 === 0 ? 1.4 : 0),
      ]),
      false,
    )
  })

const book = prop(
  "Hardback book closed or open, with ribbon; grip at spine or bottom middle",
  [124, 156],
  (v) => (v.state === "closed" ? [10, 80] : [62, 146]),
  { state: choice("closed", "open"), cover: choice("cloth", "dark", "paper"), ribbon: flag(true) },
  (p, v) => {
    const cover: Paint = v.cover === "dark" ? "ink" : v.cover === "cloth" ? "tone" : "paper"
    const trim: Paint = v.cover === "dark" ? "paper" : "ink"
    if (v.state === "closed") {
      if (v.ribbon) p.face("Ribbon", poly(pts("62 140 68 140 68 155 65 151 62 155")), "shade", fine)
      p.face("Pages", poly(pts("18 8 116 8 120 12 120 148 116 144 18 144")), "paper", mid)
      p.line(
        "Page edges",
        spread(6, (i) =>
          lines([
            [114 + i * 0.8, 10 + i * 0.8],
            [114 + i * 0.8, 144 - i * 0.2],
          ]),
        ),
        fine,
      )
      p.face("Spine", poly(pts("4 10 16 6 16 150 4 146")), v.cover === "dark" ? "ink" : "shade", heavy)
      p.line(
        "Spine bands",
        lines(pts("5 24 15 21"), pts("5 30 15 27"), pts("5 128 15 126"), pts("5 134 15 132")),
        mid,
        "paper",
      )
      p.face("Cover", rect(16, 6, 98, 144), cover, heavy)
      p.line("Hinge", lines(pts("23 8 23 148")), fine, trim)
      p.line("Border", rect(30, 18, 74, 120), fine, trim)
      if (v.cover === "paper") {
        p.fill("Cover art", poly(pts("30 96 48 74 62 90 80 62 104 96 104 138 30 138")), "shade")
        p.fill("Sun", oval(86, 46, 8), "tone")
      } else p.fill("Title plate", rect(42, 38, 50, 22), v.cover === "dark" ? "shade" : "paper")
      p.line("Title", lines(pts("48 46 86 46"), pts("52 53 82 53")), mid, v.cover === "paper" ? "ink" : "ink")
      p.taper("Cover shine", swell(pts("108 14 109 70 108 140"), 2.4), v.cover === "dark" ? "paper" : "paper")
      return
    }
    const page = (s: number) => [
      ...bend([62, 32], [62 + s * 28, 20], [62 + s * 56, 28], 10),
      [62 + s * 56, 136] as Point,
      ...bend([62 + s * 56, 136], [62 + s * 28, 128], [62, 142], 10).slice(1),
    ]
    p.face("Cover edge", poly(pts("2 34 62 40 122 34 122 146 62 152 2 146")), cover, heavy)
    for (const s of [-1, 1]) {
      p.face("Under pages", poly(page(s).map(([x, y]): Point => [x + s * 2, y + 3])), "paper", fine)
      p.face("Page", poly(page(s)), "paper", mid)
      p.fill(
        "Gutter shade",
        poly([
          [62, 34],
          [62 + s * 10, 30],
          [62 + s * 10, 136],
          [62, 140],
        ]),
        "tone",
      )
      p.line("Text", writing(p, s < 0 ? 14 : 74, 42, 38, 11, 8.2), fine)
    }
    p.line("Gutter", lines(pts("62 32 62 142")), mid)
    if (v.ribbon) p.face("Ribbon", poly(pts("66 30 70 30 74 150 71 146 68 150")), "shade", fine)
  },
)

const notebook = prop(
  "Spiral notebook, cover or ruled page, with pen; grip at the left edge middle",
  [132, 162],
  [8, 92],
  { open: flag(true), ruling: choice("lines", "grid", "blank"), pen: flag(true), seed },
  (p, v) => {
    p.face("Back sheet", rect(10, 20, 118, 140), "shade", mid)
    if (v.open) {
      p.face("Page", rect(6, 18, 118, 140), "paper", heavy)
      if (v.ruling === "lines") {
        p.line(
          "Rules",
          spread(15, (i) =>
            lines([
              [8, 36 + i * 8.4],
              [122, 36 + i * 8.4],
            ]),
          ),
          fine,
          "tone",
        )
        p.line("Margin", lines(pts("24 20 24 156")), fine)
        p.line("Handwriting", writing(p, 28, 41, 88, 6, 8.4), fine)
      }
      if (v.ruling === "grid")
        p.line(
          "Grid",
          spread(16, (i) =>
            lines([
              [8, 30 + i * 8.2],
              [122, 30 + i * 8.2],
            ]),
          ) +
            spread(14, (i) =>
              lines([
                [12 + i * 8.2, 22],
                [12 + i * 8.2, 156],
              ]),
            ),
          fine,
          "tone",
        )
      p.fill("Page curl", poly(pts("124 140 124 158 108 158")), "tone")
      p.line("Curl edge", lines(pts("124 140 110 156")), fine)
    } else {
      p.face("Cover", rect(6, 18, 118, 140), "tone", heavy)
      p.face("Label", rect(30, 72, 70, 26), "paper", mid)
      p.line("Label lines", lines(pts("36 80 94 80"), pts("36 90 94 90")), fine)
      p.taper("Cover shine", swell(pts("116 26 117 90 116 150"), 2.4), "paper")
    }
    p.fill(
      "Holes",
      spread(14, (_, t) => oval(14 + t * 102, 25, 2.2, 2)),
    )
    p.line(
      "Coils",
      spread(14, (_, t) => {
        const x = 14 + t * 102
        return poly([...bend([x - 1, 25], [x - 6, 8], [x + 2, 11], 6), [x + 3, 14]], false)
      }),
      heavy * 0.75,
    )
    p.line(
      "Coil shine",
      spread(14, (_, t) =>
        lines([
          [13 + t * 102 - 3, 14],
          [13 + t * 102 - 2, 17],
        ]),
      ),
      fine,
      "paper",
    )
    if (v.pen) {
      const a: Point = [42, 150],
        b: Point = [118, 52]
      const len = Math.hypot(b[0] - a[0], b[1] - a[1])
      const [ux, uy] = [(b[0] - a[0]) / len, (b[1] - a[1]) / len]
      const at = (t: number, s: number): Point => [a[0] + ux * t - uy * s, a[1] + uy * t + ux * s]
      p.fill("Pen shadow", poly([at(4, 6), at(len - 4, 6), at(len - 4, 9), at(4, 9)]), "tone")
      p.face("Pen barrel", poly([at(10, -4), at(len - 8, -4), at(len, 0), at(len - 8, 4), at(10, 4)]), "paper", mid)
      p.face("Pen tip", poly([at(0, 0), at(10, -3), at(10, 3)]), "shade", fine)
      p.face(
        "Pen clip",
        poly([at(len - 34, -4), at(len - 10, -4), at(len - 10, -6.6), at(len - 34, -6.6)]),
        "shade",
        fine,
      )
      p.line(
        "Pen grip",
        spread(5, (i) => lines([at(14 + i * 3.4, -3.6), at(14 + i * 3.4, 3.6)])),
        fine,
      )
    }
  },
)

const pen = prop(
  "Ballpoint, fountain pen or pencil, point up; grip near the point",
  [18, 158],
  [9, 40],
  { type: choice("ballpoint", "fountain", "pencil"), worn: flag() },
  (p, v) => {
    if (v.type === "pencil") {
      p.face("Eraser", rounded(3.4, 142, 11.2, 14, 3), "tone", mid)
      p.face("Ferrule", rect(3, 130, 12, 13), "shade", mid)
      p.line("Ferrule ribs", lines(pts("3 134 15 134"), pts("3 139 15 139")), fine)
      p.face("Body", poly(pts("3 26 15 26 15 130 3 130")), "tone", heavy)
      p.line("Facets", lines(pts("7 27 7 129"), pts("11 27 11 129")), fine)
      p.fill("Facet shade", rect(11, 27, 4, 102), "shade")
      p.face("Wood", poly(pts("9 6 15 26 12 28 9 26 6 28 3 26")), "paper", mid)
      p.fill("Graphite", poly(pts("9 1 11.2 8.4 6.8 8.4")))
      if (v.worn) p.line("Bite marks", lines(pts("3 120 6 122"), pts("15 116 12 118"), pts("3 112 5 113")), mid)
      return
    }
    if (v.type === "fountain") {
      p.face("Barrel", poly(pts("4 44 14 44 14.6 140 12 156 6 156 3.4 140")), "ink", heavy)
      p.taper("Barrel shine", swell(pts("6.6 50 6.2 100 6.6 148"), 1.6), "paper")
      p.face("Bands", rect(3.4, 44, 11.2, 4) + rect(3.8, 128, 10.4, 3), "tone", fine)
      p.face("Section", poly(pts("5 26 13 26 14 44 4 44")), "ink", mid)
      p.face("Nib", poly(pts("9 1 13.4 16 13 27 5 27 4.6 16")), "tone", mid)
      p.line("Nib slit", lines(pts("9 3 9 16")), fine)
      p.fill("Breather", oval(9, 17, 1.4))
      p.line("Nib engraving", poly(around(9, 22, 3, 2, 180, 360, 6), false), fine)
      if (v.worn) p.line("Ink stain", lines(pts("6 30 7 38")), mid, "paper")
      return
    }
    p.face("Button", rounded(6, 140, 6, 16, 2), "shade", mid)
    p.face("Barrel", poly(pts("4 46 14 46 14 142 4 142")), "paper", heavy)
    p.fill("Barrel shade", rect(10.6, 47, 3.4, 94), "tone")
    p.face("Clip", poly(pts("13 98 17 98 17 140 14.6 144 13 140")), "shade", mid)
    p.face("Grip", poly(pts("4.6 18 13.4 18 14 46 4 46")), "ink", heavy)
    p.line(
      "Grip ridges",
      spread(6, (i) =>
        lines([
          [5, 22 + i * 4],
          [13, 22 + i * 4],
        ]),
      ),
      fine,
      "paper",
    )
    p.face("Cone", poly(pts("9 3 13.4 18 4.6 18")), "tone", mid)
    p.fill("Ball", oval(9, 3, 1.2))
    if (v.worn) p.line("Bite marks", lines(pts("4 130 7 132"), pts("14 126 11 128")), mid)
  },
)

export const paper = {
  book,
  notebook,
  pen,
}
