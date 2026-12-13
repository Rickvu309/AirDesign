import { angle, choice, city, flag, oval, range, row, seed } from "./ink.js"

export const street = {
  "wire-sag": city(
    "One suspended power line with slack, splices and frayed insulation",
    200,
    78,
    { sag: range(0, 0.5, 1), gauge: range(1, 3, 6), splice: flag() },
    (p, v) => {
      const drop = Number(v.sag) * 56,
        gauge = Number(v.gauge)
      const y = (x: number) => 9 + drop * (1 - ((x - 100) / 98) ** 2)
      const arc = (a: number, b: number, offset: number) => {
        const mid = (a + b) / 2
        return `M${a} ${y(a) + offset}Q${mid} ${2 * y(mid) - (y(a) + y(b)) / 2 + offset} ${b} ${y(b) + offset}`
      }
      p.line("Cable", arc(2, 100, 0) + arc(100, 198, 0), gauge)
      p.line(
        "Insulation gleam",
        arc(17, 48, -gauge * 0.21) + arc(51, 60, -gauge * 0.21) + arc(125, 184, -gauge * 0.21),
        gauge * 0.19,
        "paper",
      )
      if (v.splice) {
        const q = p.at(100, y(100), 0.49 + gauge * 0.14)
        q.face("Sleeve", "M-12 -3L-9 -4L10 -4L13 -2L12 3L-8 4L-12 2Z", "ink", 1)
        q.line("Crimp", "M-10 -2L-5 -2M-3 -2L8 -2M7 2L10 2M-8 2L-8 -3M9 -3L9 1", 0.8, "paper")
      }
      if (p.worn) {
        const q = p.at(68, y(68))
        q.fill("Loose tape", "M-3 -3L4 -4L3 3L7 9L3 7L1 10Z")
        q.line("Frays", "M-2 1Q2 10 11 12M-2 -1L-6 -6L-9 -5M3 0Q8 3 7 6", 0.83)
      }
    },
  ),
  "chain-link-cell": city(
    "One woven fence diamond with interlocking wire bends",
    86,
    110,
    { angle, gauge: range(2, 4, 7), cut: flag(false) },
    (p, v) => {
      const n = Number(v.gauge)
      const far = "M6 60Q3 56 9 51L38 12Q43 4 48 11L77 50Q83 55 78 61"
      const near = v.cut
        ? "M5 50Q7 56 11 60L39 98Q43 105 48 99L57 86L67 87M81 50Q79 57 74 62L65 72L56 68"
        : "M5 50Q7 56 11 60L39 98Q43 105 48 99L75 62Q81 57 81 50"
      p.line("Back wire", far, n + 1.5)
      p.line("Galvanized edge", "M7 55L37 14M42 10Q45 7 49 13L70 41", n * 0.35, "paper")
      p.line("Twist clearance", "M6 51L13 63M80 52L74 63", n + 3.4, "paper")
      p.line("Front wire", near, n + 1.5)
      p.line(
        "Wire shine",
        "M6 51Q8 56 12 59L28 81M30 84L42 100M80 51L78 56L70 68" + (v.cut ? "M66 72L58 69" : "M66 74L49 96"),
        n * 0.34,
        "paper",
      )
      p.line("Crossovers", "M38 5L41 9M48 101L50 105M37 104L40 100M46 10L50 5", n)
      if (p.worn) {
        p.fill("Corrosion", "M20 37L19 30L25 31L26 27L29 31L26 35L22 34L23 38ZM30 90L31 84L36 87L40 96Z")
        p.line("Pitting", "M20 34L24 35M25 30L27 31M31 88L34 86", 1, "paper")
      }
    },
  ),
  "fence-plank": city(
    "Wood fence board with flowing grain, knots and split ends",
    64,
    184,
    { angle, seed, cap: choice("cut", "point", "round") },
    (p, v) => {
      const top = v.cap === "point" ? "L29 2L59 22" : v.cap === "round" ? "Q29 2 44 7Q55 9 59 22" : "L4 8L57 6L59 22"
      const foot = p.worn ? "L57 180L42 182L38 177L36 153L33 179L20 180L18 165L15 178L5 176" : "L58 180L4 182"
      p.face("Timber", "M4 22" + top + foot + "Z", "paper", 2.2)
      p.fill(
        "Edge grain",
        "M46 19L58 23L58 179L45 181L52 157L48 121L52 132L54 102ZM5 42L12 22L10 81L7 103L7 140L5 158Z",
        "tone",
      )
      p.fill("Shadow", "M55 26L59 22L59 178L52 180L54 158L55 169L56 136L53 111L56 122ZM5 138L9 174L15 177L6 177Z")
      const y = 64 + p.random() * 47
      const x = 26 + p.random() * 7
      const knot = p.at(x, y)
      knot.fill("Heartwood", "M-2 -23Q-3 -12 -9 -5C-18 9 1 17 1 29Q-3 14 -6 8Q11 18 7 -1Q0 -9 -2 -23Z", "tone")
      knot.fill("Knot", "M-3 -12C-4 -3 -13 0 -4 7C6 14 11 -1 1 -8Q7 7 -1 5Q-9 3 -3 -12ZM-1 -6Q5 0 0 3Q-5 0 -1 -6Z")
      knot.line(
        "Growth rings",
        "M-5 -27C-2 -12 -23 -2 -8 13Q0 20 -3 43M-12 -25Q-18 -1 -14 13L-10 27M2 -31C-5 -12 21 -6 9 11Q4 19 5 34M10 -32Q6 -19 15 -2Q19 7 12 32",
        0.75,
      )
      p.line(
        "Fibres",
        row(9, (i) => {
          const a = 8 + i * 5 + p.random() * 2
          return `M${a} ${23 + p.random() * 7}Q${a + p.random() * 5} ${y - 39} ${a - 1} ${y - 13 - p.random() * 19}M${a} ${y + 15 + p.random() * 18}Q${a - 3} 146 ${a + 1} ${151 + p.random() * 19}`
        }),
        0.54,
      )
      p.fill("Checks", "M19 20L22 22L18 50ZM46 166L43 175L44 128ZM11 120L12 150L10 159Z")
      p.fill("Nail holes", oval(16, 27, 1.6) + oval(45, 27, 1.4) + oval(16, 145, 1.9) + oval(45, 145, 1.7))
      p.chips(15, 25, 0.65)
      p.chips(28, 171, 0.72)
    },
  ),
}
