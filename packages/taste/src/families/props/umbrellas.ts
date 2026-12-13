import type { Paint } from "../shapes/index.js"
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
  rounded,
  spread,
  swell,
  type Pen,
  type Point,
} from "./ink.js"

export const drop = (x: number, y: number, s: number) =>
  poly([
    ...bend([x, y], [x + s * 1.3, y + s * 1.7], [x, y + s * 2.3], 6),
    ...bend([x, y + s * 2.3], [x - s * 1.3, y + s * 1.7], [x, y], 6).slice(1),
  ])

function drops(p: Pen, at: readonly Point[], count: number) {
  const spots = Array.from({ length: count }, () => at[Math.floor(p.random() * at.length)]!)
  p.face(
    "Rain beads",
    spots
      .map(([x, y]) => oval(x + (p.random() - 0.5) * 14, y + (p.random() - 0.5) * 10, 1.6 + p.random(), 1.3))
      .join(""),
    "paper",
    fine,
  )
}

function crook(p: Pen, x: number, top: number) {
  p.face("Handle", rounded(x - 4.6, top, 9.2, 34, 3), "tone", heavy)
  p.line(
    "Handle grain",
    lines(
      [
        [x - 1.6, top + 4],
        [x - 1.2, top + 30],
      ],
      [
        [x + 1.8, top + 8],
        [x + 2, top + 24],
      ],
    ),
    fine,
  )
  p.line(
    "Handle shine",
    lines([
      [x - 2.6, top + 5],
      [x - 2.6, top + 26],
    ]),
    mid,
    "paper",
  )
  const hook = bend([x, top + 32], [x + 2, top + 54], [x + 13, top + 50], 10)
  const tail = bend([x + 13, top + 50], [x + 24, top + 46], [x + 21, top + 33], 8)
  const path = [...hook, ...tail.slice(1)]
  p.taper(
    "Crook",
    path.map(([a, b], i): [number, number, number] => [a, b, 9.2 - i * 0.18]),
  )
  p.line(
    "Crook shine",
    poly(
      path.slice(2, 14).map(([a, b]): Point => [a - 1.2, b - 1.8]),
      false,
    ),
    fine,
    "paper",
  )
  p.face("Crook tip", oval(x + 21, top + 33, 3.6, 3), "shade", mid)
}

const open = prop(
  "Open umbrella with ribs, scalloped rim and crook handle; grip at the handle",
  [260, 250],
  [130, 200],
  { canopy: choice("plain", "dark", "clear"), wet: flag() },
  (p, v) => {
    const crown: Point = [130, 26]
    const tips = Array.from({ length: 7 }, (_, i): Point => {
      const a = (Math.PI * i) / 6
      return [130 - 122 * Math.cos(a), 104 + 22 * Math.sin(a)]
    })
    const control = (i: number): Point => {
      const a = (Math.PI * i) / 6
      return [130 - 131 * Math.cos(a), 34 + 12 * Math.sin(a)]
    }
    const rib = (i: number) => bend(crown, control(i), tips[i]!, 14)
    const rim = (i: number) => {
      const [a, b] = [tips[i]!, tips[i + 1]!]
      return bend(a, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 11], b, 8)
    }
    const dark = v.canopy === "dark",
      clear = v.canopy === "clear"
    const under = [
      ...Array.from({ length: 6 }, (_, i) => rim(i).slice(i ? 1 : 0)).flat(),
      ...bend(tips[6]!, [130, 150], tips[0]!, 12).slice(1),
    ]
    p.face("Underside", poly(under), clear ? "tone" : "shade", mid)
    p.line(
      "Stretchers",
      spread(5, (i) => lines([[130, 152], tips[i + 1]!])),
      mid,
      clear ? "ink" : "paper",
    )
    p.face("Runner", rect(126, 146, 8, 12), "ink", mid)
    p.face("Shaft", rect(128.4, 118, 3.2, 84), "shade", mid)
    const panel = (i: number) =>
      poly([
        ...rib(i),
        ...rim(i).slice(1),
        ...rib(i + 1)
          .reverse()
          .slice(1),
      ])
    const paints: Paint[] = dark
      ? ["ink", "ink", "ink", "ink", "ink", "ink"]
      : clear
        ? ["paper", "paper", "paper", "paper", "paper", "paper"]
        : ["shade", "tone", "paper", "paper", "paper", "tone"]
    for (let i = 0; i < 6; i++) p.face("Panel", panel(i), paints[i], heavy)
    if (clear) {
      p.line(
        "Far ribs",
        spread(5, (i) =>
          poly(
            bend(
              crown,
              [130 - 60 * Math.cos((Math.PI * (i + 1)) / 6), 50],
              [130 - 104 * Math.cos((Math.PI * (i + 1)) / 6), 86],
              10,
            ),
            false,
          ),
        ),
        fine,
      )
      p.fill(
        "Vinyl sheen",
        poly([...bend([150, 34], [214, 48], [232, 92], 10), ...bend([224, 92], [206, 52], [150, 40], 10)]),
        "tone",
      )
    }
    p.line(
      "Ribs",
      spread(5, (i) => poly(rib(i + 1), false)),
      dark ? mid : mid,
      dark ? "paper" : "ink",
    )
    if (dark)
      for (const i of [3, 4])
        p.taper(
          "Shine",
          swell(
            bend([crown[0] + 6 + (i - 3) * 22, 36], control(i), tips[i]!, 14)
              .slice(2, 11)
              .map(([x, y]): Point => [x - 10, y]),
            3.2,
          ),
          "paper",
        )
    else
      p.line(
        "Seam stitches",
        spread(5, (i) =>
          poly(
            rib(i + 1)
              .slice(3, 13)
              .map(([x, y]): Point => [x + 3, y + 1]),
            false,
          ),
        ),
        fine,
      )
    p.fill("Rib tips", tips.map(([x, y]) => oval(x, y + 1, 2.2)).join(""))
    p.taper("Ferrule", [
      [130, 26, 5],
      [130, 16, 3.4],
      [130, 6, 0.6],
    ])
    p.face("Crown cap", oval(130, 27, 6, 3.6), "ink", mid)
    crook(p, 130, 186)
    if (v.wet) {
      p.face("Drips", tips.map(([x, y]) => drop(x, y + 4, 2.2 + p.random() * 1.6)).join(""), "paper", fine)
      drops(p, rib(3).slice(4, 13).concat(rib(4).slice(4, 13), rib(1).slice(5, 12)), 14)
      p.line(
        "Run-off",
        spread(6, (i) =>
          lines([
            [tips[i]![0] + 4, tips[i]![1] + 14],
            [tips[i]![0] + 3, tips[i]![1] + 26],
          ]),
        ),
        fine,
      )
    }
  },
)

const closed = prop(
  "Furled umbrella with strap and crook or straight handle; grip at the handle",
  [50, 300],
  [25, 256],
  { canopy: choice("plain", "dark", "clear"), handle: choice("crook", "straight"), wet: flag() },
  (p, v) => {
    const half = (y: number) => {
      const t = (y - 22) / 184
      return t < 0.82 ? 3 + 13 * Math.sin((Math.PI / 2) * (t / 0.82)) ** 1.4 : 16 - 52 * (t - 0.82)
    }
    const ys = Array.from({ length: 24 }, (_, i) => 22 + i * 8)
    const left = ys.map((y): Point => [25 - half(y), y])
    const right = ys.map((y): Point => [25 + half(y) * 0.92, y])
    const dark = v.canopy === "dark",
      clear = v.canopy === "clear"
    const body = poly([...left, ...right.reverse()])
    p.face("Furled canopy", body, dark ? "ink" : "paper", heavy)
    if (!dark)
      p.fill(
        "Shadow side",
        poly([...ys.map((y): Point => [25 - half(y), y]), ...ys.map((y): Point => [25 - half(y) * 0.2, y]).reverse()]),
        clear ? "tone" : "shade",
      )
    const fold = (k: number) =>
      poly(
        ys.slice(1, -1).map((y): Point => [25 + half(y) * Math.sin(k + (y - 22) / 95), y]),
        false,
      )
    p.line("Folds", fold(0.4) + fold(2.2) + fold(4.1), mid, dark ? "paper" : "ink")
    if (clear) p.line("Vinyl creases", fold(1.3) + fold(3.1) + fold(5.2), fine)
    p.fill(
      "Fold flaps",
      poly([
        [25 + half(180) * 0.9, 176],
        [25 + half(196) * 0.92 + 3, 192],
        [25 + half(204), 202],
      ]),
      dark ? "paper" : "ink",
    )
    const strap = (y: number) =>
      poly([
        [25 - half(y) - 1.2, y - 4],
        [25 + half(y) + 1.2, y - 7],
        [25 + half(y) + 1.2, y + 2],
        [25 - half(y) - 1.2, y + 5],
      ])
    p.face("Strap", strap(150), dark ? "shade" : "ink", mid)
    p.face("Snap", oval(26, 148, 3.2), "paper", fine)
    p.fill("Snap centre", oval(26, 148, 1.1))
    p.fill(
      "Rib tips",
      spread(4, (i) => oval(18 + i * 4.6, 207, 1.6)),
    )
    p.taper("Ferrule", [
      [25, 24, 5.4],
      [25, 13, 3.4],
      [25, 3, 0.6],
    ])
    p.face("Shaft", rect(23.4, 206, 3.2, 34), "shade", mid)
    if (v.handle === "crook") crook(p, 25, 240)
    else {
      p.face("Handle", rounded(19.6, 238, 10.8, 56, 5), "tone", heavy)
      p.line(
        "Handle rings",
        spread(5, (i) =>
          lines([
            [20.4, 250 + i * 8],
            [29.2, 249 + i * 8],
          ]),
        ),
        mid,
      )
      p.line("Handle shine", lines(pts("22.4 244 22.4 288")), mid, "paper")
      p.face("Handle cap", rounded(19.6, 290, 10.8, 6, 3), "ink", mid)
    }
    if (v.wet) {
      drops(
        p,
        left.slice(4, 20).map(([x, y]): Point => [x + 9, y]),
        9,
      )
      p.line("Run-off", lines(pts("18 210 17 222"), pts("31 212 32 220")), fine)
    }
  },
)

export const umbrellas = { "umbrella-open": open, "umbrella-closed": closed }
