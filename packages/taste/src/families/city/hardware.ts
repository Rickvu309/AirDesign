import { angle, choice, city, flag, oval, rect, row, type Pen } from "./ink.js"

function washer(p: Pen) {
  p.face("Seat", oval(50, 52, 46, 45), "ink", 2.4)
  p.face("Washer", oval(49, 48, 46, 45), "tone", 1.9)
  p.fill(
    "Rim reflection",
    "M4 51Q8 5 54 5Q26 9 17 26L12 44L10 34ZM20 78L29 77L42 91Q26 86 20 78ZM77 80L91 58L87 73Z",
    "paper",
  )
  p.line("Concentric scoring", "M19 21Q45 0 74 15M11 55Q18 86 53 88M61 88L68 86M89 52L90 39", 0.8)
  p.chips(14, 68, 0.83)
  p.chips(63, 85, 0.7)
}

function dome(p: Pen) {
  p.face("Head", oval(49, 48, 36, 36), "paper", 2.1)
  p.fill(
    "Steel",
    "M15 52Q16 20 53 14L38 25L34 40L41 34L67 21L59 31L74 25Q93 52 69 76Q47 94 22 70L30 63L20 66L41 44L23 52L26 46Z",
    "shade",
  )
  p.fill("Falloff", "M20 65Q54 82 70 36L72 44L79 31Q97 66 59 84Q33 88 20 65Z")
  p.fill("Hot edge", "M34 67Q59 59 64 39L55 51L58 42ZM35 76Q63 87 80 54Q67 87 35 76ZM54 26L67 22L49 34Z", "paper")
  p.line("Lathe marks", "M21 39Q26 24 43 20M20 44L19 49M63 17L70 21")
  p.chips(37, 64)
}

export const hardware = {
  rivet: city(
    "Domed metal rivet with a polished crown and an optional washer",
    100,
    100,
    { angle, washer: flag() },
    (p, v) => {
      if (v.washer) washer(p)
      else p.fill("Cast shadow", oval(55, 55, 39, 40))
      dome(p)
      if (p.worn) p.line("Scratches", "M26 52L52 28M29 53L41 42M25 59L31 54M57 24L61 20", 1.3)
    },
  ),
  bolt: city(
    "Hex bolt head with bevels, a socket or a slotted drive",
    100,
    100,
    { angle, drive: choice("solid", "hex", "slot"), washer: flag() },
    (p, v) => {
      if (v.washer) washer(p)
      p.face("Hex head", "M11 44L22 21L59 12L84 33L88 49L73 80L36 88L13 66Z", "ink", 2)
      p.face("Side facets", "M13 45L37 63L37 84L15 64ZM40 71L71 64L67 76L41 82Z", "shade")
      p.fill("Facet flashes", "M14 52L33 68L35 76L14 58ZM40 78L69 69L68 72L41 81ZM79 52L85 42L85 48L73 73Z", "paper")
      p.face("Crown", "M11 45L26 16L61 9L85 31L71 62L36 69Z", "paper", 1.9)
      p.fill("Bevel", "M12 45L31 20L27 33L17 45L40 63L69 56L82 31L60 12L85 31L71 62L36 68Z", "tone")
      p.line(
        "Forged corners",
        "M29 19L56 14M16 42L26 23M38 64L67 57M76 38L81 31M22 57L22 62M25 60L25 65M28 62L28 67M31 64L31 71",
        0.96,
      )
      if (v.drive === "hex") {
        p.fill("Socket", "M31 41L38 27L55 24L67 34L60 49L43 53Z")
        p.face("Inner bevel", "M32 41L45 47L59 45L66 35L60 49L43 52Z", "shade")
      } else if (v.drive === "slot") {
        p.fill("Slot", "M20 53L72 19L77 25L26 59Z")
        p.line("Slot bevel", "M26 58L75 25", 0.9, "paper")
      }
      p.chips(31, 29, 0.8)
      p.chips(49, 59, 0.72)
    },
  ),
  "sign-plate": city(
    "Blank enamel sign plate with space for lettering and corner fixings",
    184,
    74,
    { angle, dark: flag(false), edge: choice("round", "clipped", "square") },
    (p, v) => {
      const rim =
        v.edge === "round"
          ? "M3 14Q3 3 14 3L169 3Q181 3 181 14L181 59Q181 70 169 70L14 70Q3 70 3 59Z"
          : v.edge === "clipped"
            ? "M3 14L14 3L170 3L181 14L181 59L170 70L14 70L3 59Z"
            : rect(3, 3, 178, 67)
      const enamel = v.dark ? "ink" : "paper",
        trim = v.dark ? "paper" : "ink"
      p.at(1, 2).fill("Edge shadow", rim)
      p.face("Enamel", rim, enamel, 2)
      p.line(
        "Pinstripe",
        "M10 20L10 15Q10 10 16 10L168 10Q174 10 174 16L174 57Q174 63 168 63L16 63Q10 63 10 57Z",
        1.4,
        trim,
      )
      p.fill("Rolled lip", "M4 26L7 13L8 56L13 66L10 65L6 58ZM15 66L169 65L150 69L27 69ZM98 5L159 5L155 7Z", "tone")
      p.fill("Screws", oval(16, 16, 2.6) + oval(168, 16, 2.6) + oval(16, 57, 2.6) + oval(168, 57, 2.6), trim)
      p.line("Screw slots", "M15 17L17 15M167 15L169 17M14 57L18 57M167 58L169 56", 0.95, enamel)
      if (p.worn) {
        p.fill(
          "Flaked enamel",
          "M8 50L12 51L16 47L15 52L21 51L24 57L32 61L21 61L14 58L12 63L7 58ZM139 3L155 4L151 9L148 8L146 13L143 11L141 15Z",
          trim,
        )
        p.line("Rust trails", "M16 19L17 28M166 18L167 37M169 20L169 26M25 58L34 64M146 11L146 20", 1, "shade")
      }
    },
  ),
  "pipe-joint": city(
    "Straight pipe coupling with a threaded sleeve or a bolted flange",
    100,
    146,
    { angle, fitting: choice("thread", "flange"), leak: flag(false) },
    (p, v) => {
      p.face("Pipe", "M22 3L78 3L78 142L22 142Z", "tone", 2.1)
      p.fill("Pipe shadow", "M55 4L77 4L77 141L61 141L63 127ZM22 4L28 4L25 142L22 142Z")
      p.fill(
        "Reflections",
        "M33 4L45 4L40 60L46 94L38 142L31 142ZM49 4L51 4L50 41ZM68 4L71 4L69 37ZM68 98L73 90L69 140Z",
        "paper",
      )
      p.line("Seams", "M27 9L28 43M51 116L50 139M54 12L54 30M29 125L29 137")
      p.fill("Contact", "M22 87L78 87L78 115Q47 119 22 104Z")
      if (v.fitting === "thread") {
        p.line(
          "Thread",
          row(
            5,
            (i) =>
              `M22 ${25 + 4 * i}Q47 ${35 + 4 * i} 78 ${22 + 4 * i}M22 ${101 + 4 * i}Q47 ${111 + 4 * i} 78 ${98 + 4 * i}`,
          ),
          1.35,
        )
        p.face("Socket", "M14 42Q47 34 86 42L86 97Q51 108 14 97Z", "paper", 2)
        p.fill("Hex flats", "M14 45L28 49L28 99L15 97ZM54 51L66 49L65 101L50 102Z", "shade")
        p.fill("Undercut", "M65 50L86 43L86 97Q42 109 14 97L14 88Q40 96 65 92.5Z")
        p.line("Collars", "M14 43Q49 55 86 43M16 52Q49 63 85 52M15 84Q49 94 85 84M34 58L34 85", 1.3)
        p.line("Cuts", "M72 51L72 75M75 48L75 60M17 93Q39 101 74 96", 1.4, "paper")
      } else {
        p.face("Flange", "M4 51Q48 35 96 51L96 87Q51 103 4 87Z", "paper", 2)
        p.fill("Gasket", "M4 64Q34 73 62 71L62 60L95 52L95 87L62 94L62 82.5Q34 84.5 4 76Z")
        p.line("Rings", "M4 51Q48 68 96 51M4 82Q44 97 96 82", 1.5)
        for (const x of [9, 79]) {
          p.face("Nut", rect(x, 41, 12, 12) + rect(x, 89, 12, 12), "tone")
          p.fill("Flat", rect(x + 7, 41, 5, 12) + rect(x + 7, 89, 5, 12))
        }
        p.line("Rim glint", "M7 71Q48 83 94 71M71 62L71 88", 1.1, "paper")
      }
      if (p.worn) {
        p.fill("Oxide", "M25 107L45 109L40 114L38 125L36 117L33 118L31 134L29 114Z", "shade")
        p.line("Drip marks", "M29 110L29 122M35 114L34 126M39 111L39 117", 0.8)
        p.chips(36, 60, 1.22)
      }
      p.chips(28, 117, 0.83)
      if (v.leak) {
        p.fill("Leak", "M14 95L25 97L21 105L18 119L17 103ZM18 122Q8 136 18 138Q27 137 18 122Z")
        p.line("Drop glint", "M15 132L16 135", 1.7, "paper")
      }
    },
  ),
}
