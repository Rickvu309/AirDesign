import { angle, choice, city, flag, rect, row } from "./ink.js"

export const panes = {
  "window-pane": city(
    "Glass pane with a rooftop reflection, glare or blinds",
    104,
    142,
    { angle, reflection: choice("rooftops", "glare", "blinds"), lit: flag(false) },
    (p, v) => {
      p.face("Putty", rect(2, 2, 100, 138), "paper", 2.3)
      p.fill("Recess", "M3 3L101 3L94 10L10 134L3 139Z")
      p.face("Glass", rect(9, 9, 86, 124), v.lit ? "paper" : "shade", 1)
      if (v.reflection === "rooftops") {
        p.fill("Sky", "M10 10L94 10L94 42L83 44L74 42L40 50L37 48L10 54Z", v.lit ? "tone" : "paper")
        p.fill("Clouds", "M10 55L53 43L70 45L94 37L94 54L55 56L26 62L53 54L10 67Z", "tone")
        p.fill(
          "Roof line",
          "M10 76L29 70L30 78L38 77L38 90L60 83L60 71L67 69L67 55L82 50L82 67L94 65L94 133L10 133Z",
          v.lit ? "shade" : "ink",
        )
        p.line("Aerials", "M22 76L22 34M15 38L32 35M18 42L29 40M24 71L24 45M74 57L74 29M70 34L80 31M70 38L80 35", 1)
        p.line("Wires", "M10 42Q49 71 94 48M10 46Q51 77 94 50M10 66Q54 87 94 59", 0.56)
        p.fill(
          "Reflected lights",
          "M12 81L23 78L23 81L12 84ZM70 57L77 55L77 58L70 60ZM70 63L80 60L80 62L70 65ZM40 93L52 89L52 91L40 95Z" +
            row(4, (i) => rect(64 + i * 7, 80 - i, 4, 8) + rect(64 + i * 7, 95 - i, 4, 2)),
          "paper",
        )
      } else if (v.reflection === "blinds") {
        p.fill(
          "Slats",
          row(12, (i) => `M10 ${10 + i * 10}L94 ${10 + i * 10}L94 ${17 + i * 10}L10 ${14 + i * 10}Z`),
          v.lit ? "tone" : "ink",
        )
        p.line("Cords", "M27 10L27 133M81 10L81 133", 1.3)
      } else {
        p.fill("Opposite wall", "M10 13L94 39L94 133L10 133Z", v.lit ? "tone" : "ink")
        p.fill("Transom", "M10 70L94 87L94 91L10 73ZM62 30L65 31L65 132L62 132Z", "shade")
      }
      p.fill(
        "Sky glare",
        "M10 70L44 10L59 10L10 88ZM10 95L61 12L10 104ZM46 132L94 57L94 63L56 132ZM69 132L94 92L94 102L73 132Z",
        "paper",
      )
      p.fill("Sill shadow", "M10 115L12 130L86 133L9 133ZM9 9L94 9L12 14L9 57Z")
      p.line("Bevel", "M6 136L98 136L98 8M95 133L102 140M18 138L46 138")
      if (p.worn) {
        p.line("Cracked glass", "M95 34L81 39L78 48L72 49L65 66L57 73M78 48L82 54L80 65M81 39L78 29L69 21", 0.95)
        p.chips(51, 134)
      }
    },
  ),
  "curtain-fold": city(
    "Single curtain pleat with a gathered head and a rippling hem",
    84,
    164,
    { angle, drawn: flag(false), fabric: choice("linen", "velvet") },
    (p, v) => {
      const velvet = v.fabric === "velvet"
      const out = v.drawn ? "M43 3Q44 55 69 95Q52 117 54 154" : "M17 3Q21 38 10 92L4 154"
      p.face("Drape", out + "Q59 141 70 158Q77 163 81 152Q66 102 65 3Q53 8 43 3Z", velvet ? "shade" : "paper", 2.2)
      const left = v.drawn
        ? "M45 6Q52 63 70 94L56 137Q65 115 68 151Q69 119 74 95Q60 73 56 6Z"
        : "M19 6Q18 75 6 152Q19 145 27 148Q22 118 29 81L25 104Q35 40 30 5Z"
      p.fill("Pleat", left, velvet ? "ink" : "tone")
      p.fill(
        "Core shadow",
        v.drawn
          ? "M52 7Q59 65 72 94Q64 108 62 133Q70 109 73 111L79 153Q70 104 77 94Q64 49 65 4Z"
          : "M43 4C40 49 50 77 38 138Q46 125 48 97Q47 136 41 148Q50 146 55 148Q55 91 47 54ZM61 4Q55 56 71 134L67 102L78 154Q67 91 65 4Z",
      )
      if (v.drawn) {
        p.face("Tie", "M61 89Q71 94 76 88L78 97L62 100Z", "paper", 1.4)
        p.line("Stitch", "M62 95L77 93M51 22Q56 65 68 84M57 147Q60 114 68 101")
      } else {
        p.fill("Turnback", "M5 152Q18 137 18 104L15 143L24 128L20 147ZM31 9Q36 42 30 78L38 24L42 9Z")
        p.line(
          "Weave",
          "M24 15Q27 35 20 80M35 64L31 103M31 108Q26 135 30 146M13 94L10 128M53 58Q63 95 58 108M7 148Q33 140 54 144",
        )
      }
      p.fill("Hem", "M54 149Q64 147 71 154L73 131L81 152Q77 162 70 159Q64 149 54 149Z")
      p.fill("Silk glints", "M58 11L62 9L61 50ZM70 115L74 143L71 134ZM70 156Q76 157 78 152L77 157Z", "paper")
      if (p.worn) {
        p.fill("Split hem", "M58 151L63 129L65 144L69 138L67 152L73 157Z")
        p.line("Loose threads", "M58 150Q55 160 62 162M61 151L60 158M67 152L65 161M69 151Q71 158 67 161", 0.9)
        p.line("Torn seam", "M63 146L62 152M67 146L65 153", 1.3, "paper")
      }
    },
  ),
  "shoji-cell": city(
    "One wood lattice cell with translucent washi paper and grain",
    92,
    116,
    { angle, lit: flag(), shadow: choice("bamboo", "clear", "eaves") },
    (p, v) => {
      p.face("Washi", rect(1, 1, 90, 114), v.lit ? "paper" : "tone")
      if (v.shadow === "bamboo")
        p.fill(
          "Leaf shadows",
          "M8 92Q43 66 74 9L80 9Q57 54 8 97ZM24 80Q35 48 56 39Q51 55 24 80ZM43 63Q66 48 83 52Q71 66 43 63ZM56 46Q46 18 60 8Q63 20 56 46ZM67 28Q72 19 83 18L83 28ZM9 93Q21 75 10 56Q6 72 9 93ZM17 87Q38 78 56 101Q26 97 17 87Z",
          v.lit ? "tone" : "shade",
        )
      if (v.shadow === "eaves")
        p.fill("Eaves shadow", "M7 7L84 7L84 69L70 66L70 56L54 51L54 61L7 48Z", v.lit ? "tone" : "shade")
      p.line(
        "Fibres",
        "M31 21L37 19M25 71L26 75M39 78L50 74M17 32L20 37M69 87L74 81M54 24L58 30M61 93L65 95",
        0.6,
        "shade",
      )
      p.fill("Lattice", rect(1, 1, 90, 7) + rect(1, 108, 90, 7) + rect(1, 8, 7, 100) + rect(84, 8, 7, 100))
      p.fill("Reveal", "M8 8L84 8L80 11L12 11L11 104L8 108Z", "shade")
      p.line(
        "Woodgrain",
        "M3 3L62 3M72 4L88 4M5 8L4 34M4 42L5 92M87 29L86 93M4 110L84 111M64 113L79 113",
        0.85,
        "paper",
      )
      if (p.worn) {
        p.fill("Torn corner", "M84 72L74 83L60 82L64 88L48 97L62 96L58 108L84 108Z")
        p.face("Loose paper", "M83 73Q69 85 60 82L65 88L51 96Q68 97 76 89Z", "paper", 0.8)
      }
    },
  ),
}
