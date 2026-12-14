import {
  around,
  choice,
  fine,
  flag,
  heavy,
  lattice,
  lerp,
  lines,
  machine,
  mid,
  oval,
  poly,
  range,
  rect,
  rivets,
  rounded,
  segs,
  shine,
  spread,
  tube,
  type Pen,
  type Point,
} from "./ink.js"

function sprocket(p: Pen, cx: number, cy: number, r: number, teeth: number) {
  const outline: Point[] = []
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2,
      s = Math.PI / teeth
    for (const [d, rr] of [
      [-0.55, r * 0.9],
      [-0.3, r * 1.08],
      [0.3, r * 1.08],
      [0.55, r * 0.9],
    ] as const)
      outline.push([cx + Math.cos(a + d * s) * rr, cy + Math.sin(a + d * s) * rr])
  }
  p.face("Sprocket", poly(outline), "shade", mid)
  p.line("Sprocket rim", oval(cx, cy, r * 0.78), fine, "paper")
  p.face("Sprocket web", oval(cx, cy, r * 0.5), "paper", mid)
  p.fill(
    "Sprocket holes",
    spread(5, (i) => oval(cx + Math.cos(i * 1.257) * r * 0.64, cy + Math.sin(i * 1.257) * r * 0.64, r * 0.08)),
    "ink",
  )
  p.fill("Axle", oval(cx, cy, r * 0.16), "ink")
}

function links(p: Pen, a: Point, b: Point, count: number, broken = -1) {
  for (let i = 0; i < count; i++) {
    if (i === broken) continue
    const m = lerp(a, b, (i + 0.5) / count)
    const s = lerp(a, b, i / count),
      e = lerp(a, b, (i + 1) / count)
    const h = Math.hypot(b[0] - a[0], b[1] - a[1]) / count
    const outer = i % 2 === 0
    const dx = (e[0] - s[0]) / h,
      dy = (e[1] - s[1]) / h
    const w = h * (outer ? 0.62 : 0.5)
    const corner = (u: number, v: number): Point => [m[0] + dx * u - dy * v, m[1] + dy * u + dx * v]
    const half = h * 0.62
    p.face(
      outer ? "Outer plate" : "Inner plate",
      poly([
        corner(-half, -w / 2),
        corner(0, -w * 0.38),
        corner(half, -w / 2),
        corner(half, w / 2),
        corner(0, w * 0.38),
        corner(-half, w / 2),
      ]),
      outer ? "shade" : "paper",
      mid,
    )
    p.fill("Roller", oval(...corner(half * 0.8, 0), w * 0.3), "ink")
    p.fill("Pin", oval(...corner(half * 0.8, 0), w * 0.12), "paper")
  }
}

const dish = machine(
  "Satellite dish on a mount, aimed up or level; rooftop or ground station",
  [200, 220],
  { aim: choice("up", "level"), mount: choice("station", "rooftop"), rust: flag() },
  (p, v) => {
    const up = v.aim === "up"
    const station = v.mount === "station"
    if (station) {
      p.face("Pad", rect(40, 204, 120, 12), "shade", heavy)
      lattice(p, [100, 204], [100, 122], 26, 5)
    } else {
      p.face("Wall", rect(130, 110, 60, 110), "tone", mid)
      p.line(
        "Bricks",
        spread(8, (i) => segs(`130 ${122 + i * 12} 190 ${122 + i * 12}`)) +
          spread(8, (i) => segs(`${150 + (i % 2) * 20} ${110 + i * 12} ${150 + (i % 2) * 20} ${122 + i * 12}`)),
        fine,
      )
      tube(p, "Bracket", [130, 150], [104, 150], 6, "shade", mid)
      tube(p, "Brace", [130, 180], [104, 152], 4, "shade", fine)
    }
    tube(p, "Pivot arm", [100, 126], [100, 112], 10, "shade", mid)
    const cx = 92,
      cy = up ? 70 : 76
    const rx = up ? 84 : 40,
      ry = up ? 40 : 72
    p.face("Dish back", oval(cx + (up ? 0 : 8), cy + (up ? 8 : 0), rx, ry), "shade", heavy)
    p.face("Dish", oval(cx, cy, rx, ry), "paper", heavy)
    p.fill(
      "Dish hollow",
      up
        ? poly([
            ...around(cx, cy, rx * 0.94, ry * 0.9, 0, 180, 18),
            ...around(cx, cy - ry * 0.2, rx * 0.84, ry * 0.62, 180, 0, 18),
          ])
        : poly([
            ...around(cx, cy, rx * 0.9, ry * 0.94, 90, 270, 18),
            ...around(cx - rx * 0.2, cy, rx * 0.62, ry * 0.84, 270, 90, 18),
          ]),
      "tone",
    )
    p.line("Dish rings", oval(cx, cy, rx * 0.66, ry * 0.66) + oval(cx, cy, rx * 0.33, ry * 0.33), fine)
    p.line(
      "Dish ribs",
      spread(8, (i) => lines([[cx, cy], around(cx, cy, rx, ry, i * 45, i * 45, 1)[0]!])),
      fine,
    )
    const feed: Point = up ? [cx, cy - 56] : [cx + 76, cy]
    p.line(
      "Feed struts",
      lines(
        [around(cx, cy, rx, ry, 150, 150, 1)[0]!, feed],
        [around(cx, cy, rx, ry, 30, 30, 1)[0]!, feed],
        up ? [] : [[cx, cy - ry], feed],
      ),
      mid,
    )
    p.face(
      "Feed horn",
      up ? rounded(feed[0] - 6, feed[1] - 10, 12, 16, 3) : rounded(feed[0] - 8, feed[1] - 6, 16, 12, 3),
      "ink",
      mid,
    )
    shine(
      p,
      up
        ? [
            [cx - rx * 0.7, cy - 6],
            [cx - rx * 0.3, cy - ry * 0.8],
            [cx + rx * 0.2, cy - ry * 0.9],
          ]
        : [
            [cx - 20, cy - ry * 0.6],
            [cx - 30, cy],
            [cx - 22, cy + ry * 0.6],
          ],
      3,
    )
    p.line("Dish lip", oval(cx, cy, rx * 0.97, ry * 0.97), fine, "paper")
    p.line("Feed cable", poly([feed, [cx + 6, cy + 6], [100, 116]], false), mid)
    p.face("Clamp", rounded(92, 108, 16, 8, 2), "ink", fine)
    p.fill("Clamp bolts", oval(95, 112, 1.4) + oval(105, 112, 1.4), "paper")
    p.fill("Label", up ? rect(cx - 50, cy + 8, 14, 6) : rect(cx - 30, cy + 30, 8, 14), "shade")
    p.line("Panel seams", lines(...[0.4, 0.8].map((t) => around(cx, cy, rx * t, ry * t, 200, 340, 8))), fine)
    if (v.rust)
      p.fill(
        "Rust",
        spread(16, (i) =>
          oval(
            cx - rx * 0.7 + ((i * 37) % (rx * 1.4)),
            cy - ry * 0.5 + ((i * 23) % (ry * 1.1)),
            1.4 + (i % 3) * 0.8,
            1.1,
          ),
        ),
        "shade",
      )
  },
)

const pipes = machine(
  "Pipe junction: a tee with flanges, an elbow, a valve wheel and gauge",
  [240, 200],
  { valve: flag(true), gauge: flag(true), steam: flag(), wear: flag() },
  (p, v) => {
    const run = (name: string, x: number, y: number, w: number, h: number, across: boolean) => {
      p.face(name, rect(x, y, w, h), "paper", heavy)
      p.fill(name + " shade", across ? rect(x, y + h * 0.62, w, h * 0.38) : rect(x + w * 0.62, y, w * 0.38, h), "tone")
      p.fill(name + " core", across ? rect(x, y + h * 0.78, w, h * 0.12) : rect(x + w * 0.78, y, w * 0.12, h), "shade")
      shine(
        p,
        across
          ? [
              [x + 4, y + h * 0.22],
              [x + w / 2, y + h * 0.2],
              [x + w - 4, y + h * 0.22],
            ]
          : [
              [x + w * 0.22, y + 4],
              [x + w * 0.2, y + h / 2],
              [x + w * 0.22, y + h - 4],
            ],
        Math.min(w, h) * 0.1,
      )
    }
    const flange = (x: number, y: number, w: number, h: number) => {
      p.face("Flange", rect(x, y, w, h), "shade", mid)
      const n = 4
      rivets(
        p,
        Array.from({ length: n }, (_, i): Point =>
          w < h ? [x + w / 2, y + 4 + ((h - 8) * i) / (n - 1)] : [x + 4 + ((w - 8) * i) / (n - 1), y + h / 2],
        ),
        1.6,
      )
    }
    run("Main pipe", 0, 120, 240, 40, true)
    run("Branch", 100, 40, 40, 82, false)
    p.face("Tee", rect(92, 112, 56, 56), "paper", heavy)
    p.fill("Tee shade", rect(128, 112, 20, 56), "tone")
    flange(40, 112, 10, 56)
    flange(190, 112, 10, 56)
    flange(92, 104, 56, 10)
    run("Elbow run", 140, 0, 100, 40, true)
    p.face("Elbow", poly([[100, 40], ...around(140, 40, 40, 40, 180, 270, 10), [140, 40]]), "paper", heavy)
    p.fill(
      "Elbow shade",
      poly([...around(140, 40, 26, 26, 180, 270, 8), ...around(140, 40, 34, 34, 270, 180, 8)]),
      "tone",
    )
    p.line("Elbow weld", poly(around(140, 40, 40, 40, 225, 225.1, 1).concat([[140, 40]]), false), fine)
    flange(98, 40, 44, 8)
    flange(140, 0, 8, 40)
    if (v.valve) {
      tube(p, "Valve stem", [24, 120], [24, 88], 6, "shade", mid)
      p.face("Valve wheel", oval(24, 84, 20, 6), "ink", heavy)
      p.face("Valve wheel inner", oval(24, 84, 14, 3.6), "paper", fine)
      p.line("Valve spokes", segs("10 84 38 84 24 79 24 89"), mid)
    }
    if (v.gauge) {
      tube(p, "Gauge stem", [216, 120], [216, 104], 4, "shade", fine)
      p.face("Gauge", oval(216, 92, 14), "paper", heavy)
      p.line(
        "Gauge ticks",
        spread(7, (i) =>
          lines(
            around(216, 92, 10, 10, 150 + i * 40, 150 + i * 40, 1).concat(
              around(216, 92, 12, 12, 150 + i * 40, 150 + i * 40, 1),
            ),
          ),
        ),
        fine,
      )
      p.line("Needle", segs("216 92 224 86"), mid)
      p.fill("Needle pin", oval(216, 92, 1.6))
    }
    if (v.steam) {
      p.face("Steam", oval(200, 172, 10, 7) + oval(212, 182, 13, 9) + oval(226, 190, 13, 8), "paper", fine)
      p.line("Hiss", segs("196 164 190 158 204 164 206 156"), fine)
    }
    if (v.wear) {
      p.fill(
        "Rust streaks",
        spread(10, (i) => rect(56 + i * 13, 150 + (i % 3) * 2, 1.6, 8 + (i % 4) * 2)) +
          spread(6, (i) => oval(108 + (i % 3) * 8, 50 + i * 10, 1.6, 2.4)),
        "shade",
      )
    }
  },
)

const chain = machine(
  "Bicycle chain: a drive loop on two sprockets, or a close run of links",
  [260, 120],
  { view: choice("drive", "links"), broken: flag(), grease: flag() },
  (p, v) => {
    if (v.view === "drive") {
      sprocket(p, 200, 60, 44, 32)
      sprocket(p, 46, 60, 22, 14)
      links(p, [46, 34], [200, 12], 22, v.broken ? 9 : -1)
      links(p, [46, 86], [200, 108], 22)
      p.line(
        "Wrap",
        poly(around(200, 60, 48, 48, -90, 90, 12), false) + poly(around(46, 60, 26, 26, 90, 270, 10), false),
        mid,
      )
    } else {
      links(p, [6, 60], [254, 60], 10, v.broken ? 5 : -1)
      if (v.broken) p.fill("Loose pin", rect(126, 82, 3, 14) + oval(127.5, 82, 3, 1.6), "shade")
    }
    if (v.grease)
      p.fill(
        "Grease",
        spread(14, (i) => oval(10 + ((i * 71) % 240), 40 + ((i * 29) % 44), 1.6 + (i % 3) * 0.6, 1.2)),
        "shade",
      )
  },
)

const gear = machine(
  "A machine gear: tooth count, spoked, solid or holed web, keyway",
  [160, 160],
  { teeth: range(8, 18, 40), web: choice("spokes", "solid", "holes"), keyway: flag(true), wear: flag() },
  (p, v) => {
    const n = Math.round(Number(v.teeth))
    const r = 70,
      depth = Math.max(5, 120 / n)
    const outline: Point[] = []
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2,
        s = Math.PI / n
      for (const [d, rr] of [
        [-1, r - depth],
        [-0.5, r - depth],
        [-0.32, r],
        [0.32, r],
        [0.5, r - depth],
        [1, r - depth],
      ] as const)
        outline.push([80 + Math.cos(a + d * s * 0.98) * rr, 80 + Math.sin(a + d * s * 0.98) * rr])
    }
    p.face("Gear", poly(outline), "paper", heavy)
    p.fill(
      "Gear shade",
      poly([
        ...around(80, 80, r - depth - 2, r - depth - 2, 0, 180, 18),
        ...around(80, 80, r - depth - 10, r - depth - 10, 180, 0, 18),
      ]),
      "tone",
    )
    p.line("Rim line", oval(80, 80, r - depth - 10), mid)
    if (v.web === "spokes") {
      p.fill(
        "Web gaps",
        spread(5, (i) =>
          poly([
            ...around(80, 80, r - depth - 14, r - depth - 14, i * 72 + 20, i * 72 + 52, 8),
            ...around(80, 80, 27, 27, i * 72 + 46, i * 72 + 26, 4),
          ]),
        ),
        "ink",
      )
      p.line(
        "Gap shine",
        spread(5, (i) => poly(around(80, 80, r - depth - 17, r - depth - 17, i * 72 + 24, i * 72 + 40, 5), false)),
        fine,
        "paper",
      )
    } else if (v.web === "holes") {
      p.face(
        "Lightening holes",
        spread(6, (i) => oval(80 + Math.cos(i * 1.047) * 34, 80 + Math.sin(i * 1.047) * 34, 9)),
        "ink",
        mid,
      )
    } else {
      p.face("Web", oval(80, 80, r - depth - 12), "tone", fine)
    }
    p.line("Root line", oval(80, 80, r - depth - 3), fine)
    p.line(
      "Pitch circle",
      spread(24, (k) => lines(around(80, 80, r - depth - 6, r - depth - 6, k * 15, k * 15 + 7, 2))),
      fine,
    )
    p.face("Hub", oval(80, 80, 20), "shade", heavy)
    p.line("Hub ring", oval(80, 80, 16), fine, "paper")
    p.fill(
      "Tooth shadow",
      poly([
        ...around(80, 80, r - depth - 1, r - depth - 1, 20, 160, 16),
        ...around(80, 80, r - depth - 6, r - depth - 6, 160, 20, 16),
      ]),
      "shade",
    )
    p.line("Bore chamfer", oval(80, 80, 12.4), fine)
    p.face("Set screw", oval(80, 64, 3), "ink", fine)
    p.face("Bore", oval(80, 80, 10), "ink", mid)
    if (v.keyway) p.fill("Keyway", rect(77, 66, 6, 6), "ink")
    rivets(
      p,
      Array.from({ length: 4 }, (_, i): Point => [
        80 + Math.cos(i * 1.571 + 0.78) * 15,
        80 + Math.sin(i * 1.571 + 0.78) * 15,
      ]),
      1.4,
    )
    shine(p, around(80, 80, r - depth - 8, r - depth - 8, 195, 245, 8), 2.4)
    if (v.wear)
      p.line(
        "Wear",
        spread(10, (i) => lines(around(80, 80, r - 3, r - 3, i * 36, i * 36 + 6, 2))),
        mid,
        "paper",
      )
  },
)

export const parts = {
  "satellite-dish": dish,
  "pipe-junction": pipes,
  "bicycle-chain": chain,
  gear,
}
