import { angle, city, choice, flag, oval, range, row, seed, type Pen } from "./ink.js"

function firedClay(p: Pen, dark: boolean) {
  const nick = p.worn ? 14 + p.random() * 62 : 3
  const bite = p.worn ? `L${nick} 2L${nick + 1} 4L${nick + 4} 3L${nick + 6} 6L${nick + 10} 2` : ""
  p.face("Clay", "M2 7L5 2" + bite + "L95 2L98 5L98 37L96 42L8 42L2 39Z")
  p.fill("Kiln shadow", "M2 11L4 32L9 38L53 39L56 37L61 38L91 37L95 32L98 9L98 39L96 42L7 42L2 39Z")
  p.fill("Fired face", "M5 5L35 6L49 9L84 5L96 7L94 31L91 36L65 38L61 36L53 37L9 37L4 32Z", dark ? "shade" : "tone")
  p.fill(
    "Pits",
    row(11, () => {
      const x = 7 + 81 * p.random(),
        y = 10 + 23 * p.random()
      return `M${x} ${y}L${x + 1} ${y - 1}L${x + 1 + 4 * p.random()} ${y - 0.5}Z`
    }),
  )
  p.fill("Edges", "M6 6L29 5L13 7L9 9L8 14ZM76 37L91 34L95 27L93 36ZM9 38L4 34L5 25L6 32L14 36Z")
  p.fill("Powder", "M10 10L45 7L22 10L28 11L13 11ZM58 35L75 32L69 35ZM86 7L93 6L91 11L91 8Z", "paper")
  p.line("Scuffs", row(7, (i) => `M${9 + i * 3} ${29 + (i % 3)}L${13 + i * 3} 35`) + "M77 9L90 8M8 22L8 29L11 32", 0.48)
  p.chips(nick, 3, 0.85)
  p.chips(84, 34, -1)
}

export const masonry = {
  brick: city(
    "Fired clay brick with a chipped bevel and a dark mortar lip",
    100,
    44,
    { angle, seed, dark: flag(false) },
    (p, v) => firedClay(p, Boolean(v.dark)),
  ),
  "brick-patch": city(
    "Brick wall texture with staggered mortar joints",
    202,
    112,
    { angle, seed, courses: range(3, 4, 6) },
    (p, v) => {
      const count = Math.round(Number(v.courses))
      const height = 108 / count
      for (let j = 0; j < count; j++) {
        let edges = "",
          mid = "",
          dark = "",
          cuts = "",
          grit = ""
        for (let i = 0; i < (j % 2 ? 5 : 4); i++) {
          const x = 2 + Math.max(0, 50 * i - (j % 2) * 25),
            y = 2 + height * j
          const w = j % 2 && (i === 0 || i === 4) ? 22 : 47
          const h = height - 3
          const nick = p.worn ? 1 + p.random() * 4 : 1 + p.random() * 1.5
          const shape = `M${x} ${y + 2}L${x + 2} ${y}L${x + w * 0.55} ${y + nick * 0.32}L${x + w - 2} ${y}L${x + w} ${y + nick}L${x + w} ${y + h - 1}L${x + w - 3} ${y + h}L${x + w / 2} ${y + h - nick * 0.28}L${x + nick} ${y + h}L${x} ${y + h - nick}Z`
          edges += shape
          const r = p.random()
          if (r < 0.23) dark += shape
          else if (r < 0.87) mid += shape
          cuts += `M${x + 1} ${y + 1}L${x + w - 3} ${y + 1}L${x + nick} ${y + 2.6}L${x + 1} ${y + h - 5}Z`
          grit += `M${x + w - 2} ${y + 4}L${x + w} ${y}L${x + w} ${y + h}L${x + 3} ${y + h}L${x + w - 4} ${y + h - 1.5}Z`
          if (p.worn)
            grit += `M${x} ${y + h - nick}L${x + 3} ${y + h - 3}L${x + 5} ${y + h - 4}L${x + 7} ${y + h - 2}L${x + 14} ${y + h - 1}L${x + nick} ${y + h}Z`
          grit += row(p.worn ? 6 : 2, () => {
            const a = x + 2 + p.random() * (w - 9),
              b = y + 4 + p.random() * (h - 6),
              r = 1 + p.random() * 4
            return `M${a} ${b}L${a + 1} ${b - 0.4 * r}L${a + r} ${b - 1}Z`
          })
        }
        p.face("Brick courses", edges, "paper", 1.3)
        if (mid) p.fill("Clay", mid, "tone")
        if (dark) p.fill("Clinker", dark, "shade")
        p.fill("Mortar shadows", grit)
        p.fill("Upper bevels", cuts, "paper")
      }
    },
  ),
  "roof-tile": city(
    "Curved ceramic eave tile with a rolled lip and a stamped end",
    110,
    118,
    { angle, crest: choice("swirl", "rings", "plain"), glazed: flag() },
    (p, v) => {
      p.face("Barrel", "M4 86L26 24Q34 1 61 3Q82 4 90 25L107 85Q85 108 44 104Z", "paper", 2.3)
      p.fill("Glaze", "M5 82L30 20Q44 1 66 5Q84 8 90 28L106 84L80 95L52 64L51 19L41 57Z", v.glazed ? "shade" : "tone")
      p.fill("Deep roll", "M59 5Q82 5 90 27L107 85L85 92L72 32Q69 11 59 5ZM12 67L29 21L25 40Z")
      p.fill(
        "Sky cuts",
        "M33 20Q48 4 59 7L46 14L38 44L39 22L19 72ZM69 12Q82 18 86 43L78 26ZM88 42L100 81L96 74Z",
        "paper",
      )
      p.line("Kiln lines", "M27 31Q51 1 90 28M23 42Q47 8 77 26M26 42L20 60M86 57L94 80")
      p.face("Drip edge", "M3 83Q9 82 19 73Q51 31 86 74Q97 85 107 82L107 91Q92 113 52 113Q17 113 3 94Z", "ink", 2)
      p.face("Roll", oval(53, 82, 31, 32), "tone", 2.5)
      p.face("Stamp", oval(53, 82, 26, 26), "paper", 1)
      p.fill("Rim shadow", "M25 79Q38 45 65 59Q42 53 25 79ZM29 93Q57 118 79 82Q67 115 38 104Z")
      if (v.crest === "swirl") {
        p.fill(
          "Crest",
          "M37 91C22 65 62 50 72 77C63 62 43 66 47 76C52 90 33 82 37 91ZM63 72C86 79 65 113 43 99C60 102 68 90 60 85C50 80 56 72 63 72ZM37 94Q37 82 48 84C68 86 47 103 37 94Z",
        )
      } else if (v.crest === "rings") p.line("Rings", oval(53, 82, 17) + oval(53, 82, 11), 2)
      p.line("Lip shine", "M5 87Q16 86 23 79M83 79Q95 89 105 86M21 95L15 93", 1.5, "paper")
      if (p.worn) {
        p.fill("Fractured rim", "M4 88L11 82L13 86L19 85L15 93L10 93L9 97L4 94Z", "paper")
        p.line("Crazing", "M10 89L17 81L15 70L25 63L23 57L32 48M15 70L12 66", 1.35)
        p.chips(43, 55)
      }
      p.chips(38, 33, 0.8)
    },
  ),
}
