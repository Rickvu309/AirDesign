import { blade, choice, nature, pt, range, run, stamp } from "./ink.js"

const rock = nature(
  "A chipped rock facet with a branching crack and a hatched shadow",
  [100, 80],
  { depth: range(0.25, 1, 0.78) },
  ({ paint, density, random: r }, { depth }) => {
    const d = Number(depth)
    const x = r(-14, 7)
    const join = pt(x + 20, 4)
    const left = "M-47 -16L-25 -32L-16 -29L5 -36L40 -24L46 -14L35 -6L" + join
    const face = left + "L-11 1L-19 5L-28 2L-43 3Z"
    paint("Broken plane", left + "L3 32L-10 37L-31 25L-36 26L-42 24L-43 3Z", "paper", 1.35)
    paint("Rock face", face, "tone")
    paint("Light", "M-46 -16L-25 -30L-17 -26L5 -35L40 -24L16 -24L8 -20L15 -21L-10 -8L-28 -11L-42 -5Z", "paper")
    paint(
      "Fracture",
      "M-43 3L-30 -2L-34 3L-26 9L-18 6L-15 12L-6 8L-10 5L" + join + "L3 32L-10 37L-31 25L-36 26L-42 24Z",
    )
    paint(
      "Chips",
      "M-43 5L-37 10L-34 21L-36 9L-28 20L-38 20ZM-23 13L-16 10L-11 15L-15 30ZM-11 5L-4 17L0 11L-5 14Z",
      "paper",
    )
    paint(
      "Fault line",
      "M-23 -8L-11 -8L-7 -11L-4 -11L-10 -6ZM7 -14L17 -22L32 -24L18 -21ZM2 1L25 -5L17 -1L19 -3ZM35 -6L42 -17L39 -23L46 -14Z",
    )
    paint(
      "Shale",
      run(13 * density, (i) => {
        const t = i / Math.round(13 * density)
        return blade(37 - 21 * t, -16 + 8 * t, r(-6, -3), r(4, 9), r(0.26, 0.85))
      }),
    )
    const crack = stamp(x, -29, r(-0.16, 0.16), 0.8 + d * 0.3, 0.51 + d * 0.5)
    paint(
      "Crack",
      crack(
        "M2 0L-6 13L-3 18L-13 22L-8 22L-15 35L-9 30L-5 21L1 18L-3 14ZM-4 14L-15 13L-24 18L-14 11ZM-8 25L3 23L11 28L17 27L11 30L2 25Z",
      ),
    )
    paint(
      "Cross grain",
      run(16 * density, (i) => {
        const t = i / Math.round(16 * density)
        return blade(-41 + 20 * t, -14 - 11 * t, r(-4, -1), r(1, 6), r(0.32, 1))
      }),
    )
    paint(
      "Chisel marks",
      run(17 * density, () => {
        const x = r(-25, 21)
        return blade(x, r(-9, 0), r(1, 5), r(-5, -1), r(0.4, 1.34))
      }),
    )
    paint(
      "Rock grain",
      run(16 * density, () => blade(r(-28, -5), r(11, 18), r(1, 4), r(3, 10), r(0.32, 1))),
      "paper",
    )
  },
)

const puff = nature(
  "A billowing cloud edge with a soft crown and a dark curling rim",
  [100, 62],
  { weather: choice("fair", "storm") },
  ({ paint, random: r, density }, { weather }) => {
    const storm = weather === "storm"
    const high = pt(r(-9, 2), r(-33, -28))
    const crown = "M-48 17Q-50 4 -40 2Q-39 -9 -28 -11Q-26 -18 -19 -15C-16 -27 " + high + " 7 -27"
    const rim = "Q24 -26 25 -9Q33 -15 40 -4Q47 -2 44 7Q49 9 48 15"
    paint("Vapour", crown + rim + "Q31 25 12 22Q-16 33 -48 17Z", "paper")
    const roll =
      "M-47 17Q-41 3 -29 9Q-36 -4 -22 -6Q-30 -2 -24 4Q-17 2 -14 8Q-6 -3 5 1C-1 -5 5 -16 13 -13Q5 -9 11 -4Q13 -10 17 -8Q15 2 21 3Q26 -3 34 0Q29 2 30 6Q39 3 42 12L48 15Q36 24 20 20Q4 28 -9 23Q-29 29 -47 17Z"
    paint("Shadow", roll, storm ? "shade" : "tone")
    paint(
      "Curling rim",
      crown +
        "Q-13 -28 -18 -13Q-25 -16 -27 -9Q-37 -9 -39 4Q-47 4 -48 17ZM10 -27" +
        rim +
        "Q48 8 43 8Q46 -2 39 -3Q33 -13 23 -6Q25 -23 10 -27Z",
    )
    paint(
      "Sunlit wisps",
      "M-37 11Q-32 6 -26 11Q-25 6 -19 8Q-22 8 -23 14Q-33 10 -37 11ZM-5 12Q-3 4 5 5Q-2 6 -5 12ZM24 13Q29 5 37 9Q29 7 24 13Z",
      "paper",
    )
    paint(
      "Billows",
      "M-42 8Q-34 1 -27 10Q-34 5 -42 8ZM-29 -7Q-22 -11 -17 -4Q-23 -9 -29 -7ZM10 -16Q21 -18 19 -4Q17 -14 10 -16ZM-8 -20Q-3 -25 4 -23Q-2 -23 -8 -20Z",
    )
    if (storm)
      paint(
        "Rain shadow",
        "M-45 18Q-38 8 -27 16Q-29 9 -22 10Q-13 10 -17 17Q-5 14 -3 20Q-1 7 10 11Q15 4 24 11Q32 7 40 15L47 15Q39 23 21 20Q9 29 -10 23Q-26 30 -45 18Z",
      )
    paint(
      "Frayed edge",
      run(18 * density, () => {
        const x = r(-43, 42)
        return blade(x, r(15, 19) - 0.002 * x * x, r(-5, -1), r(2, 6), r(0.32, 1))
      }),
      storm ? "paper" : "ink",
    )
  },
)

export const edges = { "rock-facet": rock, "cloud-puff": puff }
