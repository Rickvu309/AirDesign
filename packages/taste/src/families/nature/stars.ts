import { blade, nature, pt, range, run, series, stamp, tau } from "./ink.js"

const star = nature(
  "A faceted star with fine rays around each of its five points",
  [100, 100],
  { core: range(0.28, 0.55, 0.43) },
  ({ paint, random: r, density }, { core }) => {
    const inside = Number(core)
    const corners = series(10, (i) => {
      const a = (i * tau) / 10 - Math.PI / 2
      const length = i % 2 ? inside * 40 : r(35, 42)
      return { x: length * Math.cos(a), y: length * Math.sin(a) }
    })
    const outline = corners.map(({ x, y }, i) => (i ? "L" : "M") + pt(x, y)).join("") + "Z"
    paint("Star", outline)
    paint(
      "Reflecting facets",
      run(5, (i) => {
        const { x, y } = corners[i * 2]!
        const inner = corners[i * 2 + 1]!
        return `M${pt(x * 0.08, y * 0.08)}L${pt(x * 0.79 + inner.x * 0.09, y * 0.79 + inner.y * 0.09)}L${pt(inner.x * 0.82, inner.y * 0.82)}Z`
      }),
      "paper",
    )
    paint(
      "Rays",
      run(5, (i) => {
        const turn = stamp(0, 0, (i * tau) / 5)
        return turn(
          run(3 * density, (j) => {
            const x = 6 + j * 2
            const y = -24 - 0.52 * inside * 40 + j * 2
            return blade(x, y, x * 0.24, r(-11, -4), r(0.5, 1.26))
          }),
        )
      }),
    )
  },
)

const sparkle = nature(
  "A star sparkle with diffraction spikes and a broken halo",
  [100, 100],
  { stretch: range(0.35, 1, 0.76) },
  ({ paint, random: r, density }, { stretch }) => {
    const light = stamp(0, 0, 0, Number(stretch), 1)
    const cross = run(4, (i) => stamp(0, 0, (i * tau) / 4)("M0 -50C3 -13 4 -4 48 0L0 1L-1 0Z"))
    paint("Spikes", light(cross))
    paint(
      "Corona",
      light(
        run(4, (i) => {
          const turn = stamp(0, 0, ((i + 0.5) * tau) / 4)
          return turn(
            "M-4 -7Q-3 -13 -1 -16L0 -30L1 -16Q4 -12 4 -7Z" +
              run(4 * density, (j) => {
                const a = (j % 2 ? -1 : 1) * r(0.22, 0.48)
                return blade(Math.sin(a) * 14, -Math.cos(a) * 14, Math.sin(a) * 11, r(-15, -6), r(0.42, 1.26))
              }),
          )
        }),
      ),
    )
    paint(
      "Halo",
      light(
        "M-25 1Q-24 -19 -6 -23Q-27 -21 -25 1ZM-14 22Q-26 15 -24 6Q-22 15 -14 22ZM4 23Q23 18 24 2Q26 23 4 23ZM21 -7Q19 -15 8 -20Q20 -18 21 -7Z",
      ),
    )
    paint("Heart", light("M0 -15Q1 -1 13 0Q1 2 0 15Q-1 1 -13 0Q-2 -1 0 -15Z"), "paper")
  },
)

export const stars = { star, "star-sparkle": sparkle }
