import { bend, motif, paint } from "./ink.js"

const drop = "M2 -49C1 -27 -30 0 -28 22C-27 41 -13 49 2 49C20 49 30 35 28 17C26 -1 6 -20 2 -49Z"

const bead = motif(
  "A hanging water drop with a dark rim, two glints and reflected light",
  [80, 100],
  (power, lean, drift) =>
    bend(
      [
        paint("Water", drop, "paper"),
        paint("Refraction", "M-24 27Q-8 36 10 19Q22 6 9 -13C40 27 9 62 -19 37Z", "tone"),
        paint(
          "Rim",
          drop +
            "M2 -37C8 -11 26 2 24 20C22 47 -21 53 -25 22C-28 6 -4 -16 2 -37ZM-25 16Q-22 36 -6 36C14 37 20 19 16 6Q28 19 22 32Q7 55 -19 39Q-27 30 -25 16ZM-20 10Q-20 3 -9 -10Q-16 2 -20 10Z",
        ),
        paint(
          "Window light",
          "M-4 39C6 40 15 32 18 27Q17 38 -4 39ZM16 9Q21 13 20 20Q14 20 16 9ZM12 5Q11 1 14 3Q17 7 12 5Z",
          "paper",
        ),
      ],
      (x, y) => [
        x * (0.75 + 0.21 * power + drift * 0.16) + lean * (18 - y * 0.53) * 0.53 - drift * y * 0.18,
        y * (0.9 + 0.1 * power) + drift * 5 * Math.sin(y / 16),
      ],
    ),
)

const splash = motif("A splash of water that tapers to a curved point", [78, 100], (power, lean, drift) =>
  bend(
    [
      paint("Spray", "M-13 49C-9 16 -30 -44 -4 -48C16 -52 23 -25 7 0Q-9 25 -13 49Z"),
      paint("Skylight", "M-10 -19C-14 -46 3 -49 9 -36Q-1 -42 -10 -19ZM-9 19Q-9 1 9 -19Q-6 5 -9 19Z", "paper"),
      paint("Bead", "M-8 -11Q-7 -17 -4 -16Q-2 -13 -8 -11Z", "paper"),
    ],
    (x, y) => [(x + 5) * (1.08 - 0.52 * power) - lean * y * 0.28 + drift * ((y * y) / 310 - 4), y],
  ),
)

const ring = motif("A broken ripple ring on water, seen at a low angle", [100, 46], (power, lean, drift) =>
  bend(
    [
      paint("Far rim", "M-49 1C-49 -13 -13 -22 17 -16C-10 -20 -45 -10 -49 1ZM23 -15Q45 -12 49 -1Q44 -10 23 -15Z"),
      paint(
        "Lip",
        "M-49 0C-44 12 -19 15 -2 15L-7 16C14 17 40 12 48 3C43 14 16 21 -13 19L-28 16L-22 16Q-47 12 -49 0ZM-43 -2Q-39 -9 -20 -12Q-38 -7 -43 -2ZM25 11Q41 5 42 -1Q44 6 25 11Z",
      ),
      paint("Gleam", "M-34 13Q-22 16 -15 16Q-21 17 -34 13ZM0 18L22 16Q11 18 0 18Z", "paper"),
    ],
    (x, y) => [x, y * (0.37 + 0.64 * power + 0.09 * drift) * (1 + (0.19 * drift * x) / 50) + x * lean * 0.065],
  ),
)

const glint = motif("A sharp water glint across a dark sliver of reflected sky", [100, 56], (power, lean, drift) =>
  bend(
    [
      paint(
        "Reflection",
        "M-49 3L-28 0L-33 -2L-9 -3L-3 -10L1 -24L4 -7L14 -6L10 -4L42 -2L29 0L49 2L8 5L13 6L4 7L0 24L-4 7L-23 7L-15 5ZM-41 9L-16 10L-37 11ZM19 -9L36 -8L16 -7Z",
      ),
      paint("Flash", "M-38 2C-4 1 -2 0 1 -17C2 0 5 0 33 1C4 2 3 4 0 16C-2 3 -4 2 -38 2ZM-21 -1L-8 -2L-11 0Z", "paper"),
    ],
    (x, y) => [x - lean * y * 0.32 + drift * 12 * (1 - (x * x) / 2401), y * (0.42 + 0.62 * power) + drift * x * 0.075],
  ),
)

const highlight = motif("A tapered paper highlight cut for dark water or wet ink", [100, 34], (power, lean, drift) =>
  bend(
    [
      paint(
        "White cut",
        "M-49 6Q-25 2 -6 -5L-12 0Q1 -3 14 -4L7 -2Q21 -2 49 -9Q24 1 -1 4L4 1Q-24 8 -49 6ZM-32 10L-12 7L-23 10ZM18 3L35 0L25 3Z",
        "paper",
      ),
    ],
    (x, y) => [x, y * (0.35 + 0.65 * power) + x * lean * 0.06 + drift * 4 * Math.sin(x / 14)],
  ),
)

const foam = motif("One torn fleck of surf foam with a lace edge and pinholes", [100, 64], (power, lean, drift) => {
  const edge =
    "M-48 13Q-45 4 -36 6Q-39 -3 -29 -3Q-27 -17 -14 -14C-10 -27 10 -31 14 -15Q27 -22 29 -9Q39 -10 37 0Q47 1 48 8Q42 5 36 11Q30 19 17 16Q6 27 -10 20Q-22 25 -29 15Q-37 11 -48 13Z"
  return bend(
    [
      paint("Froth", edge, "paper"),
      paint(
        "Undercut",
        "M-48 13Q-46 6 -36 6Q-40 -3 -29 -3Q-27 -19 -14 -14Q-7 -34 10 -21Q-6 -29 -12 -10Q-22 -16 -26 -6L-26 -1Q-38 -3 -33 8Q-42 7 -48 13ZM16 -16Q29 -22 29 -9Q40 -10 37 0Q46 1 48 8Q42 4 36 11Q30 19 17 16Q6 27 -10 20Q-22 25 -29 15L-42 12Q-28 10 -21 14Q-19 9 -12 13C-6 19 1 13 0 8Q5 17 13 8Q20 12 22 5Q36 9 33 -2Q36 -8 25 -6Q26 -17 16 -16Z",
      ),
      paint(
        "Pores",
        drift < -0.4
          ? "M-21 -3C-22 -11 -10 -9 -13 -5Q-15 -1 -21 -3ZM-6 5C-12 -4 4 -13 10 -6C18 4 4 13 -6 5ZM19 -6Q20 -13 24 -9Q27 -3 19 -6ZM-12 4Q-9 7 -13 9Q-18 9 -12 4Z"
          : drift > 0.5
            ? "M-21 5Q-23 1 -18 1Q-13 4 -21 5ZM-10 -1Q-17 -9 -5 -8Q0 -3 -10 -1ZM0 -13Q-4 -20 3 -20Q8 -18 0 -13ZM5 2C2 -6 14 -11 18 -4Q21 8 5 2ZM24 2Q20 -3 25 -3Q31 0 24 2ZM-5 8Q-9 3 -4 3Q1 4 -5 8Z"
            : "M-15 5C-22 -1 -10 -8 -7 -2Q-5 5 -15 5ZM7 -11Q14 -12 12 -7Q6 -5 7 -11ZM17 3Q12 3 15 -1Q19 -3 17 3ZM-20 8Q-24 8 -23 5Q-19 3 -20 8Z",
      ),
      paint(
        "Bubbles",
        (drift < -0.4
          ? "M-4 1Q0 -8 7 -4Q9 3 -4 1Z"
          : drift > 0.5
            ? "M8 -1Q9 -6 14 -4Q14 -1 8 -1Z"
            : "M-14 1Q-15 -4 -10 -2Q-9 1 -14 1Z") + "M-3 17Q2 14 4 18Q0 21 -3 17ZM22 11Q27 8 30 11Q27 14 22 11Z",
        "paper",
      ),
    ],
    (x, y) => [x - lean * y * 0.12, y * (0.55 + 0.42 * power) + drift * 5 * Math.sin(x / 14)],
  )
})

const crest = motif(
  "A curling ocean wave crest with clawed foam and long current lines",
  [100, 90],
  (power, lean, drift) => {
    const lip =
      "M-48 39C-29 29 -35 -17 -4 -33Q12 -44 28 -34Q37 -35 41 -25Q48 -21 46 -12Q43 -19 38 -16Q43 -12 39 -5Q37 -15 30 -10C43 -4 34 6 26 6Q34 1 27 -2Q23 -2 21 5C13 0 23 -6 17 -8Q4 -12 -3 4Q-11 27 -30 35Q-35 36 -48 39Z"
    const trails =
      "M-43 37C-25 18 -35 -9 -10 -27C-33 -7 -23 18 -43 37ZM-39 36C-22 21 -31 -8 -11 -23C-29 -6 -20 18 -39 36ZM-33 35C-18 20 -26 -6 -9 -19C-24 0 -13 18 -33 35ZM-23 29Q-14 20 -13 7Q-12 19 -23 29ZM-20 21Q-15 9 -15 2Q-15 15 -20 21Z"
    return bend(
      [
        paint("Breaker", lip),
        paint("Undertow", trails + "M-15 -28Q11 -44 32 -27Q13 -37 -15 -28Z", "paper"),
        paint(
          "Foam",
          "M-25 0Q-25 -12 -13 -22Q-14 -17 -11 -18Q-8 -29 1 -29Q-1 -34 10 -37Q8 -35 8 -33Q17 -40 25 -32Q34 -33 38 -25Q45 -22 45 -17Q41 -22 36 -17Q37 -22 31 -21Q38 -17 38 -12Q30 -17 28 -11Q21 -18 18 -14Q22 -13 21 -8Q13 -17 6 -9Q8 -16 12 -17Q3 -17 -1 -9Q-1 -14 2 -18Q-8 -15 -11 -2L-9 -16Q-21 -3 -23 7Q-23 -3 -18 -12Z",
          "paper",
        ),
        paint(
          "Hollows",
          "M-10 -19Q-4 -31 7 -27Q-2 -27 -10 -19ZM-5 -18Q0 -25 3 -23Q0 -21 -5 -18ZM7 -30Q13 -35 17 -30Q14 -33 7 -30ZM17 -29Q27 -32 30 -22Q26 -27 24 -24Q23 -28 17 -29ZM13 -23Q12 -26 15 -26Q19 -24 13 -23ZM10 -22Q8 -24 10 -25Q12 -24 10 -22ZM-15 -9L-9 -18L-11 -12ZM30 -29Q36 -29 37 -23Q34 -27 30 -29ZM-13 25Q-5 18 -4 9Q-3 19 -13 25ZM-19 -17Q-12 -29 -7 -29Q-15 -23 -19 -17Z",
        ),
        paint(
          "Spindrift",
          "M22 -7Q26 -11 28 -6Q24 -8 22 -4ZM32 -5Q36 -4 33 0Q34 -3 32 -5ZM-17 5Q-15 -8 -9 -11Q-15 -4 -17 5ZM-10 13Q-7 -1 -2 -4Q-5 -1 -10 13ZM-24 9Q-23 5 -22 7Q-22 11 -24 9ZM-26 15L-25 11L-25 14Z",
          "paper",
        ),
      ],
      (x, y) => [
        x * 0.96 - lean * (y + 2) * 0.09 + drift * 6 * (1 - (x * x) / 2304),
        y * (0.67 + 0.35 * power) + drift * 4 * Math.sin(x / 15),
      ],
    )
  },
)

export const water = {
  "water-drop": bead,
  "splash-droplet": splash,
  "ripple-ring": ring,
  "water-glint": glint,
  "highlight-cut": highlight,
  "foam-fleck": foam,
  "wave-crest": crest,
}
