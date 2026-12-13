import type { Values } from "../shapes/index.js"
import {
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
  spread,
  swell,
  type Pen,
  type Point,
} from "./ink.js"

function hilt(p: Pen, cx: number, top: number, down: number, white: boolean, worn: boolean) {
  const y = (o: number) => top + down * o
  const wrap = white ? "paper" : "ink"
  p.face(
    "Collar",
    poly([
      [cx - 8.6, y(0)],
      [cx + 8.6, y(0)],
      [cx + 8.4, y(5)],
      [cx - 8.4, y(5)],
    ]),
    "shade",
    mid,
  )
  p.face(
    "Wrap",
    poly([
      [cx - 8, y(5)],
      [cx + 8, y(5)],
      [cx + 7.1, y(37)],
      [cx + 8, y(69)],
      [cx - 8, y(69)],
      [cx - 7.1, y(37)],
    ]),
    wrap,
    heavy,
  )
  const diamond = (i: number) => {
    const c = y(10.5 + i * 11.2),
      w = 5.4 - Math.abs(i - 2.5) * 0.35
    return poly([
      [cx, c - 4.4],
      [cx + w, c],
      [cx, c + 4.4],
      [cx - w, c],
    ])
  }
  p.fill(
    "Ray skin",
    spread(6, (i) => diamond(i)),
    white ? "tone" : "paper",
  )
  p.fill(
    "Skin nodules",
    spread(6, (i) => oval(cx - 1.2, y(10 + i * 11.2), 0.7) + oval(cx + 1.4, y(11.4 + i * 11.2), 0.6)),
    white ? "ink" : "tone",
  )
  p.line(
    "Cord twists",
    spread(6, (i) => {
      const c = y(10.5 + i * 11.2)
      return lines(
        [
          [cx - 7.6, c - 5.6],
          [cx - 3, c - 3.2],
        ],
        [
          [cx + 7.6, c - 5.6],
          [cx + 3, c - 3.2],
        ],
        [
          [cx - 2.6, c + 3.6],
          [cx + 2.6, c + 3.6],
        ],
      )
    }),
    fine,
    white ? "ink" : "paper",
  )
  p.face("Ornament", oval(cx - 2, y(37), 3.4, 2.2), "tone", fine)
  p.face(
    "Cap",
    poly([
      [cx - 8.4, y(69)],
      [cx + 8.4, y(69)],
      [cx + 7.6, y(76)],
      [cx + 4, y(78.5)],
      [cx - 4, y(78.5)],
      [cx - 7.6, y(76)],
    ]),
    "ink",
    heavy,
  )
  p.line(
    "Cap shine",
    lines([
      [cx + 4.6, y(71)],
      [cx + 5.6, y(75.5)],
    ]),
    mid,
    "paper",
  )
  if (worn)
    p.line(
      "Frayed cord",
      lines(
        [
          [cx + 8, y(46)],
          [cx + 11, y(48)],
        ],
        [
          [cx - 8, y(58)],
          [cx - 10.5, y(61)],
        ],
      ),
      fine,
    )
}

function guard(p: Pen, cx: number, y: number, h: number) {
  p.face("Spacers", rect(cx - 9, y - 1.8, 18, h + 3.6), "tone", fine)
  p.face("Guard", oval(cx, y + h / 2, 20, h / 2), "ink", heavy)
  p.line(
    "Guard rim light",
    lines([
      [cx - 14, y + 1.2],
      [cx + 11, y + 1.2],
    ]),
    fine,
    "paper",
  )
}

const katana = prop(
  "Katana sword with wrapped hilt, guard and tempered blade; grip at the hilt",
  [44, 330],
  [22, 287],
  { hamon: choice("wave", "straight", "none"), wrap: choice("black", "white"), glint: flag(true), worn: flag() },
  (p, v) => {
    const back = (y: number) => 27.6 + 5 * ((231 - y) / 223) ** 2
    const wide = (y: number) => 11.2 - 3 * ((231 - y) / 223)
    const ys = Array.from({ length: 21 }, (_, i) => 231 - i * 9.75)
    const spine: Point[] = ys.map((y) => [back(y), y])
    const tip: Point = [back(8) + 0.4, 6]
    const edgeTop: Point = [back(36) - wide(36), 36]
    const kissaki = bend(edgeTop, [back(36) - wide(36) - 0.6, 14], tip, 8)
    const edge: Point[] = ys.filter((y) => y >= 36).map((y) => [back(y) - wide(y), y])
    const blade = [...spine, tip, ...kissaki.slice(1, -1).reverse(), ...edge.reverse()]
    p.face("Blade", poly(blade), "paper", heavy)
    const ridge = (y: number): Point => [back(y) - wide(y) * 0.34, y]
    p.fill(
      "Ridge plane",
      poly([...ys.filter((y) => y >= 36).map(ridge), [back(36), 36], ...spine.filter(([, y]) => y >= 36).reverse()]),
      "tone",
    )
    if (v.hamon !== "none") {
      const wave = (y: number) => (v.hamon === "wave" ? 0.11 * Math.sin(y / 6.5) + 0.05 * Math.sin(y / 2.3) : 0)
      const temper = ys.filter((y) => y >= 36 && y <= 226).map((y): Point => [back(y) - wide(y) * (0.68 - wave(y)), y])
      p.fill("Temper haze", poly([...temper, ...[...temper].reverse().map(([x, y]): Point => [x + 1.6, y])]), "tone")
      p.line("Temper line", poly(temper, false), fine)
    }
    p.line("Ridge line", poly([...ys.filter((y) => y >= 36).map(ridge), [back(16), 14]], false), fine)
    p.line("Point line", lines([edgeTop, ridge(36)]), fine)
    p.taper(
      "Reflection",
      swell(
        ys.filter((y) => y > 70 && y < 222).map((y): Point => [back(y) - wide(y) * 0.5, y]),
        1.7,
      ),
    )
    p.taper("Point reflection", swell(bend([edgeTop[0] + 2.2, 34], [back(22) - 3, 20], [tip[0] - 1, 11], 6), 1.1))
    if (v.worn) {
      p.fill(
        "Nicks",
        spread(4, (i) => {
          const y = 80 + i * 37,
            x = back(y) - wide(y)
          return poly([
            [x - 0.4, y - 2],
            [x + 1.6, y],
            [x - 0.4, y + 1.6],
          ])
        }),
      )
      p.line(
        "Scratches",
        lines(
          [
            [back(150) - 6, 150],
            [back(140) - 2, 141],
          ],
          [
            [back(102) - 5, 104],
            [back(96) - 2, 97],
          ],
        ),
        fine,
      )
    }
    p.face("Collar", poly(pts("16 231 28 231 29.4 245 14.6 245")), "tone", mid)
    p.line("Collar file", lines(pts("18 234 21 243"), pts("22 234 25 243"), pts("26 234 28 239")), fine)
    p.line("Collar shine", lines(pts("17.6 233 16.6 243")), mid, "paper")
    guard(p, 22, 245, 7)
    hilt(p, 22, 252, 1, v.wrap === "white", Boolean(v.worn))
    if (v.glint) {
      const [gx, gy] = [back(64) - 4, 64]
      p.face(
        "Glint",
        poly([
          [gx, gy - 13],
          [gx + 1.6, gy - 1.6],
          [gx + 9, gy],
          [gx + 1.6, gy + 1.6],
          [gx, gy + 13],
          [gx - 1.6, gy + 1.6],
          [gx - 9, gy],
          [gx - 1.6, gy - 1.6],
        ]),
        "paper",
        fine,
      )
    }
  },
)

const sheath = prop(
  "Katana scabbard with cord, sword in or out; grip just below the mouth",
  [42, 330],
  [20, 108],
  { sword: choice("in", "out"), finish: choice("lacquer", "wood"), cord: flag(true), worn: flag() },
  (p, v) => {
    const mid_ = (y: number) => 20 + 3.2 * ((y - 86) / 244) ** 2
    const half = (y: number) => 7.6 - 1.2 * ((y - 86) / 244)
    const ys = Array.from({ length: 17 }, (_, i) => 92 + i * 14)
    const left = ys.map((y): Point => [mid_(y) - half(y), y])
    const right = ys.map((y): Point => [mid_(y) + half(y), y])
    const lacquer = v.finish === "lacquer"
    p.face(
      "Scabbard",
      poly([...left, [mid_(326) - 4, 329], [mid_(326) + 4, 329], ...right.reverse()]),
      lacquer ? "ink" : "paper",
    )
    if (lacquer) {
      p.taper(
        "Lacquer shine",
        swell(
          ys.slice(1, -2).map((y): Point => [mid_(y) + half(y) * 0.45, y]),
          2.2,
        ),
        "paper",
      )
      p.taper(
        "Lacquer glow",
        swell(
          ys.slice(3, 9).map((y): Point => [mid_(y) - half(y) * 0.5, y]),
          1,
        ),
        "paper",
      )
    } else {
      p.fill(
        "Wood shade",
        poly([
          ...ys.map((y): Point => [mid_(y) + half(y) * 0.35, y]),
          ...ys.map((y): Point => [mid_(y) + half(y), y]).reverse(),
        ]),
        "tone",
      )
      p.line(
        "Wood grain",
        spread(3, (i) =>
          poly(
            ys.map((y): Point => [mid_(y) - 4 + i * 3 + Math.sin(y / 17 + i) * 0.9, y]),
            false,
          ),
        ),
        fine,
      )
    }
    p.face(
      "End cap",
      poly([
        [mid_(310) - half(310) - 0.4, 310],
        [mid_(310) + half(310) + 0.4, 310],
        [mid_(326) + 4.6, 328],
        [mid_(326) - 4.6, 328],
      ]),
      "shade",
      mid,
    )
    p.face("Mouth ring", poly(pts("11.6 86 28.4 86 28.2 94 11.8 94")), lacquer ? "tone" : "shade", mid)
    p.face("Cord knob", poly(pts("12.4 118 8.6 120 8.6 128 12.4 130")), "shade", mid)
    if (v.cord) {
      const band = bend([8.4, 124], [-6, 170], [10, 214], 14)
      p.face(
        "Cord",
        poly([...band.map(([x, y]): Point => [x - 2.2, y]), ...band.reverse().map(([x, y]): Point => [x + 2.2, y])]),
        "paper",
        mid,
      )
      p.line(
        "Cord braid",
        spread(9, (i) => {
          const [x, y] = bend([8.4, 124], [-6, 170], [10, 214], 10)[i + 1]!
          return lines([
            [x - 2, y - 1.4],
            [x + 2, y + 1.4],
          ])
        }),
        fine,
      )
      p.taper("Cord tail", swell(bend([10, 214], [16, 232], [12, 252], 8), 3.2, 0.3))
    }
    if (v.worn)
      p.line(
        "Scuffs",
        lines(
          [
            [mid_(200) - 4, 196],
            [mid_(200) - 1, 205],
          ],
          [
            [mid_(260) + 2, 256],
            [mid_(260) + 4, 262],
          ],
          [
            [mid_(290) - 3, 288],
            [mid_(290) - 3, 294],
          ],
        ),
        mid,
        lacquer ? "paper" : "ink",
      )
    if (v.sword === "in") {
      guard(p, 20, 79, 7)
      hilt(p, 20, 79, -1, false, Boolean(v.worn))
    } else {
      p.face("Mouth", oval(20, 86, 7.6, 2.2), "ink", mid)
      p.line("Mouth lip", lines(pts("13.6 87.6 26.4 87.6")), fine, "paper")
    }
  },
)

const sword = prop(
  "Double-edged knight's sword with cross guard and pommel; grip at the hilt",
  [72, 320],
  [36, 266],
  { guard: choice("straight", "curved"), blade: choice("broad", "slim"), glint: flag(true), worn: flag() },
  (p: Pen, v: Values) => {
    const hw = v.blade === "broad" ? 9.5 : 6.2
    const edge = (s: number): Point[] => [
      [36 + s * hw, 226],
      [36 + s * hw * 0.98, 120],
      ...bend([36 + s * hw * 0.95, 66], [36 + s * hw * 0.85, 22], [36, 5], 8),
    ]
    p.face("Blade", poly([...edge(-1), ...edge(1).reverse()]), "paper", heavy)
    const inner = (s: number): Point[] => [
      [36 + s * hw * 0.5, 226],
      [36 + s * hw * 0.5, 66],
      [36, 14],
    ]
    p.fill("Shaded bevel", poly([...edge(-1).slice(0, -1), ...inner(-1).reverse()]), "tone")
    p.line("Bevel lines", poly(inner(-1), false) + poly(inner(1), false), fine)
    p.face(
      "Fuller",
      poly([
        [36 - hw * 0.2, 214],
        [36 + hw * 0.2, 214],
        [36 + hw * 0.16, 92],
        [36, 80],
        [36 - hw * 0.16, 92],
      ]),
      "shade",
      fine,
    )
    p.line(
      "Fuller light",
      lines([
        [36 + hw * 0.08, 208],
        [36 + hw * 0.08, 98],
      ]),
      fine,
      "paper",
    )
    p.taper(
      "Edge reflection",
      swell(
        [
          [36 + hw * 0.72, 214],
          [36 + hw * 0.72, 150],
          [36 + hw * 0.7, 100],
          [36 + hw * 0.6, 60],
        ],
        1.7,
      ),
    )
    if (v.worn) {
      p.fill(
        "Nicks",
        poly([
          [36 - hw - 0.3, 150],
          [36 - hw + 1.8, 153],
          [36 - hw - 0.3, 156],
        ]) +
          poly([
            [36 + hw + 0.3, 112],
            [36 + hw - 1.6, 115],
            [36 + hw + 0.3, 117],
          ]),
      )
      p.fill(
        "Rust",
        oval(36 - hw * 0.7, 196, 1.4, 1) + oval(36 - hw * 0.6, 201, 0.9) + oval(36 + hw * 0.3, 184, 1.1),
        "shade",
      )
    }
    if (v.guard === "straight") {
      p.face("Cross guard", poly(pts("6 226 66 226 66 235 6 235")), "shade", heavy)
      p.face("Finials", oval(5, 230.5, 4.4, 5.4) + oval(67, 230.5, 4.4, 5.4), "ink", mid)
      p.line("Guard shine", lines(pts("9 228.4 63 228.4")), fine, "paper")
    } else {
      const arm = (s: number) => bend([36, 231], [36 + s * 22, 238], [36 + s * 31, 214], 10)
      for (const s of [-1, 1])
        p.face(
          "Quillon",
          poly([
            ...arm(s).map(([x, y]): Point => [x, y - 4.2]),
            ...arm(s)
              .reverse()
              .map(([x, y]): Point => [x, y + 4.2]),
          ]),
          "shade",
          heavy,
        )
      p.face("Finials", oval(5, 212, 4.2) + oval(67, 212, 4.2), "ink", mid)
    }
    p.face("Centre block", oval(36, 230.5, 7, 6.4), "ink", mid)
    p.line("Block shine", lines(pts("38.4 227 40.4 231")), mid, "paper")
    p.face("Grip", poly(pts("30 236 42 236 40.6 262 42 288 30 288 31.4 262")), "tone", heavy)
    p.line(
      "Wire wrap",
      spread(10, (i) =>
        lines([
          [30.8, 239 + i * 5],
          [41.2, 243 + i * 5],
        ]),
      ),
      mid,
    )
    p.line(
      "Wrap light",
      spread(10, (i) =>
        lines([
          [32, 240.6 + i * 5],
          [36, 242.2 + i * 5],
        ]),
      ),
      fine,
      "paper",
    )
    p.face("Ferrules", rect(29, 235, 14, 3.4) + rect(29, 286, 14, 3.4), "shade", mid)
    p.face("Pommel", oval(36, 301, 11.5, 11.8), "shade", heavy)
    p.face("Pommel boss", oval(36, 301, 6, 6.2), "tone", mid)
    p.taper("Pommel shine", swell(bend([29, 296], [31, 291], [37, 290.6], 6), 1.8), "paper")
    p.face("Button", rect(33, 312.4, 6, 4.6), "ink", mid)
    if (v.glint) {
      const [gx, gy] = [36 + hw * 0.4, 46]
      p.face(
        "Glint",
        poly([
          [gx, gy - 14],
          [gx + 1.6, gy - 1.6],
          [gx + 10, gy],
          [gx + 1.6, gy + 1.6],
          [gx, gy + 14],
          [gx - 1.6, gy + 1.6],
          [gx - 10, gy],
          [gx - 1.6, gy - 1.6],
        ]),
        "paper",
        fine,
      )
    }
  },
)

export const blades = { katana, "katana-sheath": sheath, "western-sword": sword }
