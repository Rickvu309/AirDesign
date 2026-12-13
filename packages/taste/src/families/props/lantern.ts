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
  rounded,
  spread,
  swell,
  type Point,
} from "./ink.js"

const lantern = prop(
  "Hanging paper or silk lantern, lit or dark, with ribs; grip at the top hook",
  [100, 182],
  [50, 6],
  { style: choice("paper", "silk"), lit: flag(true), crest: flag() },
  (p, v) => {
    const lit = Boolean(v.lit)
    p.line("Hanger", lines(pts("50 10 50 30")), mid)
    p.face("Hook", oval(50, 8, 3.6), "paper", mid)
    if (v.style === "paper") {
      const rx = (y: number) => 42 * Math.sin((Math.PI * (y - 26)) / 136) ** 0.55
      const ys = Array.from({ length: 21 }, (_, i) => 36 + i * 5.8)
      const body = poly([...ys.map((y): Point => [50 - rx(y), y]), ...ys.map((y): Point => [50 + rx(y), y]).reverse()])
      p.face("Paper", body, lit ? "paper" : "tone", heavy)
      p.fill(
        "Body shade",
        poly([...ys.map((y): Point => [50 + rx(y), y]), ...ys.map((y): Point => [50 + rx(y) * 0.55, y]).reverse()]),
        lit ? "tone" : "shade",
      )
      p.line(
        "Ribs",
        ys
          .slice(1, -1)
          .map((y) => poly(around(50, y, rx(y), 3.6, 0, 180, 12), false))
          .join(""),
        fine,
      )
      if (v.crest) {
        p.face("Crest", oval(50, 92, 15), "paper", heavy)
        p.fill(
          "Crest commas",
          spread(3, (i) => {
            const a = (i / 3) * Math.PI * 2
            const [x, y] = [50 + Math.cos(a) * 6, 92 + Math.sin(a) * 6]
            return poly([
              ...around(x, y, 4.6, 4.6, a * 57.3, a * 57.3 + 360, 10),
              ...bend(
                [x + Math.cos(a + 1.6) * 4.6, y + Math.sin(a + 1.6) * 4.6],
                [x + Math.cos(a + 2.6) * 8, y + Math.sin(a + 2.6) * 8],
                [x + Math.cos(a + 3.4) * 9, y + Math.sin(a + 3.4) * 9],
                4,
              ),
            ])
          }),
        )
      }
      p.face(
        "Top cap",
        poly([...around(50, 30, 22, 5, 180, 360, 10), ...around(50, 38, 22, 5, 0, 180, 10)]),
        "ink",
        mid,
      )
      p.face(
        "Bottom cap",
        poly([...around(50, 152, 22, 5, 180, 360, 10), ...around(50, 160, 22, 5, 0, 180, 10)]),
        "ink",
        mid,
      )
      p.line("Cap shine", lines(pts("34 32 44 30"), pts("34 154 44 152")), fine, "paper")
    } else {
      const outlineOf = (s: number) => [
        ...bend([50, 34], [50 + s * 62, 50], [50 + s * 40, 120], 12),
        ...bend([50 + s * 40, 120], [50 + s * 22, 140], [50, 146], 8).slice(1),
      ]
      p.face("Top ring", rounded(40, 26, 20, 9, 2), "shade", mid)
      p.face("Silk", poly([...outlineOf(-1), ...outlineOf(1).reverse()]), lit ? "paper" : "tone", heavy)
      p.fill("Silk shade", poly([...outlineOf(1), ...bend([50, 146], [74, 110], [56, 36], 12)]), lit ? "tone" : "shade")
      p.line(
        "Ribs",
        spread(5, (_, t) => {
          const s = -0.8 + t * 1.6
          return poly(
            [
              ...bend([50, 34], [50 + s * 62, 50], [50 + s * 40, 120], 12),
              ...bend([50 + s * 40, 120], [50 + s * 22, 140], [50, 146], 8).slice(1),
            ],
            false,
          )
        }),
        mid,
      )
      p.face("Bottom ring", rounded(42, 144, 16, 8, 2), "shade", mid)
      p.fill(
        "Fringe",
        spread(13, (_, t) => {
          const x = 41 + t * 18
          return poly([
            [x - 0.5, 152],
            [x + 0.5, 152],
            [x + (t - 0.5) * 6 + 0.3, 178],
            [x + (t - 0.5) * 6 - 0.3, 178],
          ])
        }),
      )
      p.face("Bead", oval(50, 156, 4.2, 3.4), "paper", fine)
    }
    if (lit)
      p.taper("Glow", swell(v.style === "paper" ? pts("24 60 20 96 24 130") : pts("22 70 18 96 26 124"), 2.4), "paper")
  },
)

export const lanterns = {
  lantern,
}
