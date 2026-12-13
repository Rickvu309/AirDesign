import {
  bend,
  fine,
  flag,
  heavy,
  lines,
  mid,
  poly,
  prop,
  pts,
  rect,
  rounded,
  seed,
  spread,
  swell,
  tube,
  type Pen,
  type Point,
} from "./ink.js"

function wood(p: Pen, face: readonly Point[], grain: number) {
  p.face("Wood top", poly(face), "paper", heavy)
  const [a, b, , d] = face
  p.line(
    "Wood grain",
    spread(grain, (i, t) => {
      const s = t * 0.86 + 0.07
      const from: Point = [a![0] + (d![0] - a![0]) * s, a![1] + (d![1] - a![1]) * s]
      const wobble = (p.random() - 0.5) * 4
      return poly(
        Array.from({ length: 8 }, (_, k): Point => [
          from[0] + (((b![0] - a![0]) * k) / 7) * 0.96,
          from[1] + ((b![1] - a![1]) * k) / 7 + Math.sin(k * 1.1 + i) * 1.2 + wobble * (k / 7),
        ]),
        false,
      )
    }),
    fine,
    "tone",
  )
}

const desk = prop(
  "Japanese school desk, wood top on steel legs, bag hook; grip at the front edge",
  [200, 202],
  [120, 90],
  { bag: flag(true), worn: flag(), seed },
  (p, v) => {
    for (const leg of [pts("20 66 22 168"), pts("150 56 152 158")]) tube(p, "Back leg", leg, 5, "tone", mid)
    tube(p, "Back bar", pts("22 160 152 150"), 4, "tone", fine)
    p.face("Book box", poly(pts("54 92 188 82 188 110 54 120")), "shade", heavy)
    p.face("Box side", poly(pts("16 68 54 92 54 120 16 96")), "tone", heavy)
    p.taper("Box shine", swell(pts("60 98 120 93 182 88"), 2), "paper")
    for (const leg of [pts("58 92 60 198"), pts("184 84 186 190")]) {
      const [x, y] = leg[1]!
      tube(p, "Front leg", leg, 6, "tone", mid)
      p.face("Foot cap", rounded(x - 4, y - 4, 8, 6, 2), "ink", fine)
    }
    tube(p, "Foot bar", pts("60 184 186 176"), 4.4, "tone", fine)
    tube(p, "Side bar", pts("22 156 60 186"), 4, "tone", fine)
    p.face("Top edge", poly(pts("54 84 190 74 190 82 54 92")), "shade", heavy)
    p.face("Top side", poly(pts("12 58 54 84 54 92 12 66")), "tone", heavy)
    wood(p, pts("12 58 148 50 190 74 54 84"), 9)
    p.line("Edge light", lines(pts("56 83 188 73.4")), fine, "paper")
    p.face("Hook", poly(pts("190 86 196 86 196 98 192 102 190 98")), "ink", fine)
    if (v.bag) {
      p.line("Bag strap", lines(pts("193 96 182 124"), pts("193 96 198 124")), mid)
      p.face("Hanging bag", poly(pts("176 122 200 122 200 170 176 172")), "ink", heavy)
      p.line("Bag flap", lines(pts("176 140 200 140")), fine, "paper")
      p.face("Bag clasp", rect(185, 136, 6, 7), "shade", fine)
    }
    if (v.worn) {
      p.line(
        "Carved doodles",
        poly(bend([70, 66], [78, 58], [86, 66], 4), false) +
          poly(bend([86, 66], [94, 58], [102, 66], 4), false) +
          lines(pts("70 66 86 78 102 66"), pts("120 58 150 62"), pts("124 66 140 64")),
        fine,
      )
      p.fill("Chipped edge", poly(pts("100 88 108 87 104 91")) + poly(pts("160 79 166 78.6 163 82")), "paper")
    }
  },
)

const chair = prop(
  "School chair, wood seat and back on steel tubes; grip at the backrest top",
  [140, 232],
  [70, 14],
  { worn: flag(), seed },
  (p, v) => {
    tube(p, "Back legs", pts("24 128 24 210"), 5, "tone", mid)
    tube(p, "Back legs", pts("100 130 100 204"), 5, "tone", mid)
    tube(p, "Back frame", bend([36, 50], [34, 90], [26, 128], 8), 5, "tone", mid)
    tube(p, "Back frame", bend([104, 54], [104, 92], [102, 130], 8), 5, "tone", mid)
    p.face("Seat edge", poly(pts("44 138 126 142 126 149 44 145")), "shade", heavy)
    p.face("Seat side", poly(pts("18 122 44 138 44 145 18 129")), "tone", heavy)
    wood(p, pts("18 122 100 124 126 142 44 138"), 6)
    for (const leg of [pts("46 142 48 224"), pts("122 146 124 220")]) {
      const [x, y] = leg[1]!
      tube(p, "Front legs", leg, 6, "tone", mid)
      p.face("Foot cap", rounded(x - 4, y - 4, 8, 6, 2), "ink", fine)
    }
    tube(p, "Rungs", pts("48 200 124 196"), 4, "tone", fine)
    tube(p, "Rungs", pts("24 190 48 206"), 3.6, "tone", fine)
    p.face("Backrest edge", poly(pts("110 14 114 16 112 58 108 56")), "shade", mid)
    wood(p, pts("28 10 110 14 108 56 30 52"), 5)
    p.line("Backrest curve", poly(bend([30, 31], [70, 38], [109, 35], 8), false), fine)
    if (v.worn) {
      p.line("Scratches", lines(pts("40 20 52 26"), pts("80 40 92 44"), pts("60 128 76 132")), fine)
      p.fill("Chip", poly(pts("100 140 108 141 104 145")), "paper")
    }
  },
)

export const school = {
  "school-desk": desk,
  "school-chair": chair,
}
