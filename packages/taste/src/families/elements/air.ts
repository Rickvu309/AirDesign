import { bend, motif, paint, warp } from "./ink.js"

const rain = motif("One tapered rain streak with a split tail and beaded tip", [56, 100], (power, lean, drift) =>
  bend(
    [
      paint("Rain", "M0 -49L1 -12L1.7 -21C1 -7 3 13 2 27Q2 41 0 45Q-2 42 -2 29L-1 -14L0 6ZM0 46Q2 48 0 49Q-2 49 0 46Z"),
      paint("Wet edge", "M0 37Q1 34 1 20Q1.8 36 0 37Z", "paper"),
    ],
    (x, y) => [x * (0.48 + power) * (1 + 0.45 * drift) + lean * y * 0.45 + drift * y * 0.086, y],
  ),
)

const snow = motif(
  "A six-armed snowflake with tapered forks and a star at its center",
  [100, 100],
  (power, lean, drift) => {
    const twig =
      drift < -0.4
        ? "M-2 -9L-2 -20L-13 -32L-12 -36L-3 -30L-5 -39L0 -49L5 -39L3 -30L12 -36L13 -32L2 -20L2 -9L7 -12L8 -8L0 -3L-7 -8L-8 -12Z"
        : drift > 0.5
          ? "M-2 -9L-2 -16L-11 -21L-12 -25L-2 -20L-2 -26L-13 -32L-15 -37L-8 -34L-2 -30L-2 -36L-8 -41L-7 -44L-1 -40L0 -49L2 -40L8 -44L8 -40L2 -35L2 -30L12 -37L14 -33L2 -25L2 -20L10 -25L11 -22L2 -15L2 -9L7 -12L8 -8L0 -3L-7 -8L-8 -12Z"
          : "M-2 -9L-2 -18L-9 -23L-13 -31L-8 -28L-2 -22L-1 -31L-7 -37L-8 -41L-5 -40L-1 -36L0 -49L2 -37L7 -41L6 -37L1.5 -31L2 -22L13 -30L11 -25L2 -17L2 -9L7 -12L8 -8L0 -3L-7 -8L-8 -12Z"
    const crystal =
      drift < -0.4
        ? "M0 -45L2 -39L0 -28L-2 -39ZM-8 -31L-1 -26L0 -15L-2 -24ZM3 -26L10 -32L5 -26Z"
        : "M0 -7L-1 -18L0 -20L1 -17ZM0 -26L0 -33L1 -31ZM-10 -28L-5 -23L-8 -25ZM3 -20L10 -27L8 -24Z"
    function arms(path: string) {
      return Array.from({ length: 6 }, (_, k) => {
        const angle = (k * Math.PI) / 3 + lean * 0.48 + drift * 0.25
        const c = Math.cos(angle),
          s = Math.sin(angle)
        return warp(path, (x, y) => {
          const a = x * (y >= -12 ? 1 : 0.62 + 0.56 * power + (y < -32 ? drift * 0.24 : 0))
          const b = y + drift * Math.sin(y / 7) * 1.3
          return [a * c - b * s, b * c + a * s]
        })
      }).join("")
    }
    return [paint("Branches", arms(twig)), paint("Ice facets", arms(crystal), "paper")]
  },
)

const smoke = motif("A rounded smoke puff with a curling lip and feathered shadow", [100, 90], (power, lean, drift) => {
  const edge =
    "M-44 19Q-51 3 -36 -5C-42 -23 -26 -33 -14 -29C-5 -44 18 -41 23 -25Q39 -27 39 -10C54 -1 45 24 31 23Q25 39 7 34Q-5 45 -20 33Q-35 35 -44 19Z"
  return bend(
    [
      paint("Smoke", edge, "paper"),
      paint(
        "Half light",
        "M-43 6Q-42 15 -31 12Q-32 7 -26 3Q-28 13 -18 15C-22 8 -18 -1 -10 -1C-20 8 -7 18 4 12Q10 7 9 1C20 5 35 -2 31 -14Q38 -14 38 -5Q44 -5 45 5Q45 20 31 22Q25 38 7 33Q-6 45 -20 32Q-48 31 -43 6Z",
        "tone",
      ),
      paint(
        "Roll",
        "M-39 2Q-42 -5 -36 -5C-43 -23 -24 -34 -14 -29C-6 -44 19 -41 23 -25Q36 -28 39 -13Q33 -26 18 -21Q24 -30 9 -36Q-6 -40 -15 -22L-15 -27Q-36 -30 -33 -8L-29 -3Q-36 -6 -39 2ZM-15 -4Q-11 -14 1 -9Q0 -16 11 -20Q4 -15 4 -5Q-8 -12 -15 -4ZM38 -12C54 -2 46 24 31 24Q26 40 7 35Q-7 46 -20 33Q-44 34 -46 13Q-47 4 -41 0Q-47 9 -41 18Q-40 13 -36 13Q-35 30 -19 28Q-11 36 -3 35Q-9 32 -9 27Q3 37 11 25Q27 31 27 18Q32 8 39 9Q31 12 31 19Q49 14 38 -12Z",
      ),
      paint(
        "Feathering",
        "M-34 17L-25 25Q-32 22 -34 17ZM-31 15L-23 23L-25 19ZM-24 17L-15 24L-21 21ZM-17 20L-10 24L-14 23ZM8 16Q21 18 21 6Q24 17 8 16ZM15 19Q22 18 24 12Q23 19 15 19ZM21 20L26 16L24 19ZM-26 -25Q-21 -29 -18 -25ZM-30 -20L-27 -24L-27 -22ZM-33 30Q-28 35 -17 36Q-25 37 -33 30ZM-15 39L-8 40L-11 41ZM31 27Q39 24 44 18Q40 26 31 27ZM40 27L45 23L44 26Z",
      ),
    ],
    (x, y) => [
      x * (0.91 + 0.07 * power) - lean * y * 0.14 + drift * (y * y * 0.004 - 2),
      y * (0.74 + 0.18 * power) + drift * 6 * Math.sin(x / 18),
    ],
  )
})

const dust = motif(
  "A low dust puff edge with scallops, dry hatching and a trailing skid",
  [100, 56],
  (power, lean, drift) => {
    const edge =
      "M-49 17Q-37 15 -34 6Q-31 -4 -23 -2C-28 -16 -12 -23 -4 -15Q11 -31 22 -12Q33 -16 33 -4Q40 -6 42 4L49 12Q31 14 18 19L-7 17L-29 20Z"
    return bend(
      [
        paint("Dust", edge, "paper"),
        paint(
          "Sand",
          "M-45 17L-27 7Q-22 11 -19 4Q-12 8 -7 1Q-4 9 6 5Q14 10 18 2Q26 3 25 -5Q27 3 33 1L41 9L12 15L-21 16Z",
          "tone",
        ),
        paint(
          "Leading edge",
          "M-49 17Q-36 12 -36 6Q-31 -5 -24 -3C-28 -17 -11 -23 -4 -15Q9 -32 22 -12Q33 -17 33 -4Q40 -7 42 4L49 12L39 6Q39 -3 30 0Q33 -10 23 -10Q24 -7 22 -5C16 -24 2 -20 -6 -9Q-14 -23 -21 -9Q-14 -12 -13 -6Q-26 -12 -22 2Q-32 -2 -34 10ZM-48 19L-29 14L-33 17L2 12L-8 16L17 14L-21 21L-14 18ZM14 18L33 12L29 15L45 13L20 20Z",
        ),
        paint(
          "Dry brush",
          "M-30 9L-20 3L-23 7ZM-21 9L-12 3L-16 7ZM-17 10L-6 3L-11 8ZM-5 9L4 5L2 7ZM-3 -3Q4 -10 10 -4Q5 -6 -3 -3ZM17 8L25 3L23 6ZM23 9L30 4L28 7ZM29 9L34 6L33 8Z",
        ),
      ],
      (x, y) => [
        x * 0.95 - lean * y * 0.18 + drift * 9 * (1 - (x * x) / 2401),
        y * (0.66 + 0.38 * power) + drift * 3.7 * Math.sin(x / 13),
      ],
    )
  },
)

export const air = { "rain-streak": rain, snowflake: snow, "smoke-puff": smoke, "dust-puff-edge": dust }
