import { blade, nature, patches, pt, range, run, series, wind } from "./ink.js"

const needles = nature(
  "A fan of pine needles bound in a woody sheath",
  [100, 96],
  { spread: range(0.45, 1, 0.88) },
  ({ random: r, density, paint }, { spread }) => {
    const n = Math.round(30 * density)
    const fan = series(n, (i) => {
      const a = (i / (n - 1) - 0.5) * 1.32 * Number(spread) + r(-0.08, 0.08)
      const length = (79 - 23 * Math.abs(a)) * r(0.65, 1)
      const u = Math.sin(a) * length,
        v = -Math.cos(a) * length
      const x = r(-1.9, 1.9),
        y = r(31, 33)
      const bend = r(-6, 7) + a * 13
      return { needle: blade(x, y, u, v, r(0.68, 1.76), bend), shine: blade(x, y, u * 0.8, v * 0.8, 0.34, bend * 0.67) }
    })
    paint("Needles", patches(fan.map((f) => f.needle)))
    paint(
      "Ribs",
      fan
        .filter((_, i) => i % 4 === 0)
        .map((f) => f.shine)
        .join(""),
      "paper",
    )
    paint("Sheath", "M-2 46L-5 29L-7 23L-1 29L0 22L3 28L7 21L4 34L2 45Z")
    paint("Scales", "M-3 29L1 34L-2 33L-1 40ZM1 43L1 36L3 33Z", "paper")
  },
)

function grass(x: number, y: number, lean: number, h: number, w: number, arch: number) {
  const p = (side: number) => pt(x + side * w * 0.41, y)
  const base = (s: number) => pt(x + lean * 0.075 + s * w * 0.68, y - h * 0.53)
  const end = (s: number) =>
    pt(x + lean * 0.42 + s * w * 0.16, y - h - arch * Math.abs(lean) + s * w * 0.27 * Math.sign(lean))
  const edge = (left: number, right: number) =>
    `M${p(left)}C${base(left)} ${end(left)} ${pt(x + lean, y - h)}C${end(right)} ${base(right)} ${p(right)}Z`
  return { edge: edge(-1, 1), rib: edge(-0.52, -0.08) }
}

const single = nature(
  "A curved blade of grass with a bright ridge",
  [70, 100],
  { wind, width: range(4, 15, 10) },
  ({ paint, random: r, density, wind }, { width }) => {
    const lean = wind * 47 + r(-6, 6)
    const x = -lean / 2
    const h = r(83, 90)
    const w = Number(width)
    const arch = r(0.03, 0.24)
    const stem = grass(x, 47, lean, h, w, arch)
    paint("Blade", stem.edge)
    paint("Ridge", stem.rib, "paper")
    paint(
      "Fibres",
      run(3 * density, () => blade(x + r(-0.15, 0.15) * w, 46, lean * 0.045, r(-25, -9), r(0.3, 0.7), -lean * 0.04)),
      "paper",
    )
  },
)

const tuft = nature(
  "A tuft of long grass bending in the wind",
  [100, 84],
  { wind },
  ({ paint, density, wind, random: r }) => {
    const n = Math.round(density * 19)
    const blades = series(n, (i) => {
      const f = (i / (n - 1)) * 2 - 1
      const h = (76 - 42 * Math.abs(f)) * r(0.58, 1)
      const x = f * 11 + r(-4, 4) - wind * 9
      const lean = f * 27 + wind * 28 * (1 - Math.abs(f) * 0.65) + r(-6, 6)
      return grass(x, r(37, 40), lean, h, r(1.3, 5.1), r(0.05, 0.43))
    })
    paint("Grass", patches(blades.map((b) => b.edge)))
    paint(
      "Folded blades",
      blades
        .filter((_, i) => i % 3 !== 0)
        .map((b) => b.rib)
        .join(""),
      "paper",
    )
    paint("Root shadow", blade(-18 - wind * 9, 39, 36, 0, 3.4, -2))
    paint(
      "New growth",
      run(12 * density, () => {
        const f = r(-1, 1)
        return blade(f * 14 - wind * 9, 39, f * 25 + wind * 9, r(-19, -3), r(0.65, 2.6), -f * 11)
      }),
    )
  },
)

export const grasses = { "pine-needles": needles, "grass-blade": single, "grass-tuft": tuft }
