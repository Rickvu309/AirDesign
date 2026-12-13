import { bend, motif, paint } from "./ink.js"

const flame = motif("A tongue of fire curling around a split white core", [96, 100], (power, lean, drift) =>
  bend(
    [
      paint(
        "Tongue",
        drift < -0.4
          ? "M7 -49C-19 -29 25 -15 11 6Q25 0 20 -17C39 16 20 49 -1 49C-31 47 -33 22 -20 3Q-11 -9 -17 -19Q-6 -13 -10 0C2 -12 -19 -35 7 -49Z"
          : drift > 0.5
            ? "M9 -49C-3 -21 20 -30 10 -4Q21 -9 19 -29Q29 -12 18 6Q28 1 29 -9C38 12 20 17 24 27Q32 27 32 20Q34 42 3 49Q-24 47 -24 33Q-34 27 -31 10Q-29 19 -23 18Q-25 -1 -17 -13Q-11 -22 -18 -36Q-2 -26 -10 -7C-1 -16 -16 -35 9 -49Z"
            : "M11 -49C-19 -27 26 -13 13 7Q23 2 24 -9C36 15 22 22 25 30Q27 33 32 28C27 42 14 49 -1 49C-23 48 -34 30 -28 11Q-24 2 -26 -8Q-19 -4 -19 10C-21 -8 -9 -13 -17 -29Q-8 -24 -5 -13Q-8 -37 11 -49Z",
      ),
      paint(
        "Heart",
        drift < -0.4
          ? "M-4 46C-28 38 -15 21 -10 11Q-13 23 -8 23C-4 22 6 10 -1 -13C13 6 4 13 9 20Q16 17 17 9Q22 28 -4 46ZM-1 -26Q-4 -33 2 -39Q-1 -32 -1 -26Z"
          : "M-4 48C-19 38 -22 26 -16 17Q-15 28 -10 28C-15 11 5 6 -3 -16C11 1 -1 13 7 19Q13 22 15 10Q19 25 10 31Q14 33 18 28Q16 43 -4 48ZM-1 -26Q-3 -33 4 -40Q-1 -32 -1 -26ZM24 8Q25 18 19 24Z",
        "paper",
      ),
      paint(
        "Cinder",
        "M-2 45C-12 35 4 34 0 21Q8 29 -2 45ZM-24 -14Q-21 -21 -24 -26Q-29 -20 -24 -14ZM15 0Q10 -5 16 -13Q13 -8 15 0Z",
      ),
    ],
    (x, y) => [
      x * (0.76 + 0.2 * power) - (lean * 0.2 + drift * 0.21) * y + drift * 3 * Math.cos(y / 13),
      y * (0.8 + 0.2 * power),
    ],
  ),
)

const spark = motif("A fire spark with a white-hot head and a hairline wake", [56, 100], (power, lean, drift) =>
  bend(
    [
      paint(
        "Spark",
        "M-3 49Q-2 12 -6 -13L-5 -8Q-4 -3 -9 -29Q-10 -40 -3 -48L-4 -42Q1 -50 5 -46Q10 -42 6 -32L3 -18L2 -24ZM3 17Q3 -4 6 -22Q8 -21 3 17ZM-9 -13L-8 3L-10 -6Z",
      ),
      paint("Hot point", "M-5 -31Q-4 -43 3 -43Q6 -40 -5 -21ZM-3 -16L0 -27L-2 1Z", "paper"),
    ],
    (x, y) => [x * (0.6 + 0.46 * power) - lean * y * 0.25 + drift * (0.15 * y + 1.5 * Math.cos(y / 18)), y],
  ),
)

const flakes = "M-24 23L-14 9L-15 -6L-6 -11L-9 5L-2 20L-13 29ZM13 -27L22 -18L17 -5L12 -9Z"

const ember = motif(
  "A drifting ember from a fire with a charred edge and glowing fissures",
  [86, 100],
  (power, lean, drift) => {
    const ash =
      drift < -0.4
        ? "M-21 23L-16 12L-6 19L-12 36ZM-12 -4L0 -20L5 -11L-1 6ZM11 -12L19 -23L13 0L4 2ZM4 9L18 1L8 17Z"
        : drift > 0.5
          ? "M-13 -5L-6 -10L2 -27L9 -30L-1 -2L-15 9ZM-13 34L-2 8L14 4L9 17L-3 22Z"
          : flakes
    return bend(
      [
        paint(
          "Coal",
          "M-28 23L-18 7L-18 -8L-6 -14L-1 -29Q11 -31 20 -46L16 -29Q26 -28 26 -19L20 -3L24 3L11 23L4 26Q-1 42 -22 47L-19 36ZM-27 8L-21 -8L-22 3ZM-11 -16Q-7 -32 3 -37ZM12 29L24 13L21 24ZM-11 48L-2 41L-5 46Z",
        ),
        paint("Ash bed", ash, "paper"),
        paint("Ash", ash, "shade"),
        paint(
          "Fissures",
          drift < -0.4
            ? "M-20 40L-12 27L-12 15L-5 5L-9 -5L0 -10L13 -33L6 -9L-3 -3L3 7L16 4L1 13L-7 9L-8 25ZM17 -22L20 -17L16 -10ZM-7 33L-3 21L7 19Z"
            : drift > 0.5
              ? "M-20 27L-11 11L0 3L4 -21L13 -30L10 -16L8 -6L18 -17L16 -8L4 3L0 17L-3 22L-4 8ZM-11 34L-3 26L14 15L5 26ZM-15 2L-8 -8L-8 -2ZM17 5L21 3L15 12Z"
              : "M-13 38L-6 22L1 16L-2 5L6 -5L4 -17L14 -36L7 -16L12 -3L5 0L4 10L10 8L3 21L-3 23ZM-14 8L-5 -7L-9 6ZM11 16L20 1L17 10ZM-18 27L-12 19L-14 26Z",
          "paper",
        ),
      ],
      (x, y) => [x * (0.73 + 0.29 * power) - lean * y * 0.27 + drift * (Math.sin(y / 9) * 2.5 + x * 0.16), y],
    )
  },
)

export const fire = { "flame-tongue": flame, spark, ember }
