import { blade, choice, nature, patches, pt, range, run, series, stamp } from "./ink.js"

const clump = nature(
  "A clump of foliage with torn leaf edges and a deep underside",
  [100, 76],
  { light: choice("dappled", "sunlit", "shadow") },
  ({ paint, random: r, density }, { light }) => {
    const wave = r(0, 6)
    const rim = series(24, (i) => {
      const a = (i * Math.PI) / 12
      const radius = r(0.79, 0.99) + Math.sin(5 * a + wave) * 0.105 + Math.sin(8 * a) * 0.045
      return [39 * radius * Math.cos(a), 26 * radius * Math.sin(a)] as const
    })
    const outline = (from: number, to: number) =>
      series(to - from, (i) => {
        const [x, y] = rim[i + from]!
        const [u, v] = rim[(i + from + 1) % rim.length]!
        const a = ((i + from + 0.5) * Math.PI) / 12
        const tooth = (t: number, h: number) =>
          "L" + pt(x + (u - x) * t + h * Math.cos(a), y + (v - y) * t + h * Math.sin(a))
        return tooth(0, 0) + tooth(r(0.11, 0.45), r(1, 5)) + tooth(0.46, r(-1, 1)) + tooth(r(0.49, 1.2), r(0, 4))
      }).join("")
    const bottom = "M" + pt(...rim[0]!) + outline(0, 12) + "L" + pt(...rim[12]!)
    const top = outline(12, 24)
    const y = light === "sunlit" ? 8 : light === "shadow" ? -7 : 0
    const shade = (height: number) =>
      run(12, (i) => {
        const x = i * 4.9 - 29
        const h = (height + Math.sin(i * 1.65 + wave) * 5 + r(-2, 2) - x * 0.09) * (1 - (x * x) / 1230)
        return "L" + pt(x, h) + "L" + pt(x + 2, h + r(-3, 2)) + "L" + pt(x + 3, h + 2)
      })
    paint("Foliage", bottom + top + "Z", "paper", 0.88)
    paint("Half light", bottom + shade(y - 5) + "Z", "tone")
    paint("Understory", bottom + shade(y + 3) + "Z")
    const tuft = (x: number, y: number, k: number) => {
      const twist = r(-2.7, 1.4)
      return run(3, (i) => {
        const a = twist + i * 0.84 + r(-0.32, 0.32)
        const size = k * r(1.5, 5.6)
        return blade(x, y, size * Math.cos(a), -size * Math.sin(a), r(0.68, 2.16) * k, r(-1, 1))
      })
    }
    paint(
      "Leaf tips",
      patches(
        rim.map(([x, y]) => tuft(x, y, r(0.78, 1.24))),
        10,
      ),
    )
    const sprig = "M-9 0Q-3 2 -6 -2L-2 0L-3 -4Q2 0 1 2L5 -1L4 2L10 1Q5 5 1 4L3 6L-3 4L-2 3Q-7 4 -9 0Z"
    const sprays = (h: number) =>
      run(7 * density, (i) => {
        const x = r(-28, 28)
        const rise = (h + Math.cos(x * 0.27) * 4 + r(-4, 3)) * (1 - (x * x) / 1400)
        return stamp(x, rise, r(-0.65, 0.22), r(0.53, 1.06), i % 2 ? 0.72 : 1)(sprig)
      })
    paint("Overlaps", sprays(y - 6))
    paint("Rim light", sprays(y + 5), "paper")
    paint(
      "Dapple",
      patches(
        series(34 * density, () => {
          const x = r(-30, 30)
          return tuft(x, r(-18, y + 6) * (1 - (x * x) / 1750), r(0.4, 1.18))
        }),
        10,
      ),
    )
    paint(
      "Skylight",
      patches(
        series(19 * density, () => {
          const x = r(-28, 28)
          return tuft(x, r(y + 1, 20) * (1 - (x * x) / 1750), r(0.42, 1))
        }),
        10,
      ),
      "paper",
    )
  },
)

const bark = nature(
  "Broken bark strokes running around a knot in the wood",
  [66, 100],
  { knot: range(0.3, 1, 0.8) },
  ({ paint, density, random: r }, { knot }) => {
    const scale = Number(knot)
    const x = r(-6, 6),
      y = r(-9, 9)
    const eye = stamp(x, y, -0.19, scale * 0.85, scale)
    paint("Knot", eye("M-8 27C-7 13 -17 9 -10 -7L-3 -19L-3 -13Q6 -30 10 -12Q14 -2 8 4L9 1Q7 9 2 12L0 27L-3 13Z"))
    paint(
      "Growth rings",
      eye("M-6 13Q-15 -3 3 -15L-3 -2L-3 -8Q-8 3 -6 13ZM-4 10Q9 3 6 -10Q14 1 -4 10ZM-2 5C-4 0 0 -7 3 -8L1 -2L4 -4Z"),
      "paper",
    )
    for (const side of [-1, 1]) {
      const n = Math.round(7 * density)
      paint(
        "Furrows",
        patches(
          series(n, (i) => {
            const u = (i + r(0.15, 0.85)) / n
            const offset = side * (3 + u * 22)
            const width = r(0.54, 3.2) * (1 - u * 0.48)
            const point = (t: number, w: number) => {
              const z = t * 49
              const bulge = Math.exp(-(((z - y) / (scale * 17)) ** 2)) * scale * (1 - u) * 12
              return pt(x * (1 - u) + offset + side * bulge + Math.sin(t * 5 + u * 2) * 2 + width * w, z)
            }
            const top = r(-1, -0.23),
              end = r(0.31, 1),
              split = r(0.14, 0.43)
            return `M${point(top, 0)}L${point(top * 0.4, 1)}L${point(top * 0.48, 0.48)}Q${point(0.05, 1.7)} ${point(split, 0.3)}L${point(split - 0.1, 0.67)}L${point(end, 0)}Q${point(0.41, -0.15)} ${point(split, -0.5)}Q${point(0.01, 0.4)} ${point(top * 0.41, -0.16)}Z`
          }),
          8,
        ),
      )
    }
    paint(
      "Splinters",
      patches(
        series(26 * density, () => {
          const u = r(-28, 28),
            v = r(-46, 29)
          return blade(u, v, r(-4, 2), r(4, 17), r(0.3, 1.4), r(-2, 2))
        }),
      ),
    )
  },
)

export const wood = { "foliage-clump": clump, "bark-strokes": bark }
