import { blade, choice, nature, patches, pt, range, run, series, stamp } from "./ink.js"

const face = choice("light", "dark")
const fold = range(0.45, 1, 0.92)

const broad = nature(
  "A broad leaf with a serrated edge and branching veins",
  [66, 100],
  { face, fold },
  ({ paint, random: r, density }, { face, fold }) => {
    const dark = face === "dark"
    const leaf = stamp(0, 0, 0, Number(fold), 1)
    const tip = r(6, 14)
    const right = "M-4 29C15 29 24 14 27 2L24 4Q29 -4 26 -18L24 -14Q24 -25 19 -32L19 -28Q14 -35 " + pt(tip, -48)
    const body =
      right + "Q6 -39 -10 -32L-8 -32Q-22 -26 -25 -16L-21 -19Q-29 -9 -28 2L-25 -2Q-25 14 -18 20L-19 16Q-15 26 -4 29Z"
    paint("Leaf", leaf(body), dark ? "ink" : "paper", 1.6)
    if (!dark) paint("Turned edge", leaf(right + "Q-3 -17 -4 29Z"), "ink")
    const veins = series(5 * density + 1, (i) => {
      const f = (i + r(0.15, 0.65)) / (Math.round(5 * density + 1) + 0.6)
      const y = 25 - 53 * f,
        x = -4 + 6 * f * f
      const reach = 8 + Math.sin(Math.PI * f) * 11
      return { x, y, reach }
    })
    paint("Stem", leaf("M-17 48Q-6 36 -5 19L-2 22Q-5 40 -14 49Z"))
    const ribs = (side: number) =>
      veins
        .map(({ x, y, reach }) => {
          const u = side * reach * r(0.81, 1),
            v = r(-11, -6)
          return (
            blade(x, y, u, v, 1.05, -4 * side) + blade(x + u * 0.53, y + v * 0.5 - 1.6, u * 0.17, v * 0.62, 0.55, side)
          )
        })
        .join("")
    paint("Veins", leaf(ribs(-1) + (dark ? "" : "M-5 29Q-6 -23 9 -43Q-3 -16 -3 28Z")), dark ? "paper" : "ink")
    paint(
      "Rib light",
      leaf(ribs(1) + "M-4 26Q-4 -22 10 -44Q-1 -17 -2 21ZM15 -26L19 -20L21 -9Q18 -19 15 -26ZM19 -13L22 -7L21 -4Z"),
      "paper",
    )
  },
)

const maple = nature(
  "A Japanese maple leaf with seven pointed lobes",
  [100, 100],
  { face, spread: range(0.72, 1, 0.96) },
  ({ paint, random: r, density }, { face, spread }) => {
    const dark = face === "dark"
    const lobes = series(7, (i) => {
      const a = (i - 3) * 0.64 * Number(spread)
      const length = [32, 46, 55, 65, 55, 46, 32][i]! * r(0.91, 1.01)
      const lean = r(-3, 3)
      const local = stamp(0, 17, a, length / 60, length / 60)
      const tip = pt(lean, -60)
      const side = "Q5 -46 7 -40L8 -43L7 -34L10 -37L8 -28L11 -31L7 -19L9 -22Q9 -16 3 -9L0 0Z"
      const d = "M0 0Q-5 -13 -10 -21L-7 -19L-11 -31L-8 -29L-10 -38L-7 -35L-7 -44L-5 -40Q-2 -50 " + tip + side
      const shine = run(3 * density, (j) => {
        const y = -12 - 7 * j
        return blade(0, y, 6, r(-10, -6), 0.85, -1)
      })
      return {
        body: local(d),
        shadow: local("M0 0Q-1 -27 " + tip + side),
        light: local("M-1 -2Q0 -31 " + tip + "Q1 -28 1 -6Z" + shine),
      }
    })
    paint("Petiole", "M-1 15Q-1 36 -14 46L-12 49Q1 38 1 16Z")
    paint("Lobes", lobes.map((l) => l.body).join(""), dark ? "ink" : "paper", 1.4)
    if (!dark) paint("Pleats", lobes.map((l) => l.shadow).join(""))
    paint(
      "Veins",
      patches(
        lobes.map((l) => l.light),
        4,
      ),
      "paper",
    )
  },
)

const bamboo = nature(
  "A narrow bamboo leaf with a bent tip and lengthwise veins",
  [48, 100],
  { face, fold },
  ({ paint, random: r, density }, { face, fold }) => {
    const dark = face === "dark"
    const leaf = stamp(0, 0, 0, Number(fold), 1)
    const tip = pt(r(14, 23), -49)
    const outside = "M-16 36C-16 -6 13 -18 " + tip
    paint("Bamboo leaf", leaf(outside + "C20 14 -9 13 -16 36Z"), dark ? "ink" : "paper", 1.4)
    paint("Stem", leaf("M-20 49L-17 29L-14 28L-17 47Z"))
    if (!dark) paint("Fold", leaf(outside + "C16 -16 -11 1 -16 36Z"))
    const veins = (side: number) =>
      run(3 * density, (i) => {
        const w = (side * (i + 1) * r(1.65, 2.1)) / density
        return `M-15 31C${pt(-10 + w, 5)} ${pt(14 + w, -10)} 18 -39C${pt(14 + w * 0.8, -10)} ${pt(-10 + w * 0.75, 6)} -15 31Z`
      })
    if (!dark) paint("Fine grain", leaf(veins(1)))
    paint("Glints", leaf(veins(-1) + (dark ? veins(1) : "") + "M-15 32Q-11 10 7 -8Q-9 11 -15 32Z"), "paper")
  },
)

const petal = nature(
  "A single notched sakura petal with a curled lip",
  [80, 100],
  { fold },
  ({ paint, random: r, density }, { fold }) => {
    const petal = stamp(0, 0, r(-0.1, 0.1), Number(fold), 1)
    const notch = pt(r(-4, 4), r(-33, -23))
    const edge = "M-6 48C-10 25 -48 -7 -27 -38Q-20 -48 -7 -46Q-6 -40 " + notch + "Q13 -46 19 -44C47 -25 17 18 -6 48Z"
    paint("Petal", petal(edge), "paper", 1.8)
    paint("Curl", petal("M-6 48C-2 31 35 -12 19 -44Q53 -29 -6 48Z"))
    paint("Petal folds", petal("M-6 48Q-17 9 -17 -25Q-12 -1 -4 24Q3 21 17 -8Q8 21 -6 48Z"), "tone")
    paint(
      "Grain",
      petal(
        run(6 * density, (i) => {
          const x = (i / (Math.round(6 * density) - 1) - 0.5) * 25
          return blade(-6 + x * 0.12, 42 - Math.abs(x) * 0.7, x, r(-29, -12), r(0.5, 1.35), x * 0.3)
        }) +
          "M-7 -46L" +
          notch +
          "L-3 -39ZM-25 -40Q-44 -17 -17 26Q-47 -13 -25 -40Z",
      ),
    )
  },
)

export const leaves = { "broad-leaf": broad, "maple-leaf": maple, "bamboo-leaf": bamboo, "sakura-petal": petal }
