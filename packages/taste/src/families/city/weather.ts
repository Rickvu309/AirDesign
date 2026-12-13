import { city, choice, oval, range, row, seed, type Pen } from "./ink.js"

function fissure(p: Pen, length: number, width: number, bend: number) {
  const knots = [{ x: 0, y: 0 }]
  let x = 0,
    y = 0,
    edge = "M0 0",
    lip = "M0 0",
    back = ""
  for (let i = 1; i <= 10; i++) {
    const depth = width * (1 - i / 10) * (0.5 + p.random())
    y += ((length - y) / (11 - i)) * (i === 10 ? 1 : 0.5 + p.random())
    x = (bend * i) / 10 + (p.random() - 0.5) * length * 0.15
    knots.push({ x, y })
    edge += `L${x} ${y}`
    lip += `L${x - depth * 1.5} ${y}`
    back = `L${x + depth} ${y}` + back
  }
  p.fill("Broken aggregate", lip + back + "Z", "tone")
  p.fill("Fissure", edge + back + "Z")
  return knots
}

export const weather = {
  "concrete-crack": city(
    "Branching concrete fracture with a chipped lip and hairline tips",
    104,
    160,
    { seed, split: range(1, 3, 6), width: range(1, 3, 6) },
    (p, v) => {
      const q = p.at(50, 55)
      const width = Number(v.width)
      const knots = fissure(q, 103, width, 12)
      fissure(p.at(50, 55, -1, -1), 53, width * 0.7, 14)
      for (let i = 0; i < Math.round(Number(v.split)); i++) {
        const knot = knots[Math.floor(i * 1.4)]!
        const side = i % 2 ? 1 : -1
        const height = (i % 3 === 0 ? -1 : 1) * (0.4 + p.random() * 0.6)
        const branch = q.at(knot.x, knot.y, side * (0.5 + p.random() * 0.5), height)
        branch.fill(
          "Splinter",
          i % 2 ? "M0 0L12 3L17 13L33 18L17 14L11 5Z" : "M0 0L9 9L18 7L24 19L32 21L23 20L17 9L8 11Z",
        )
        branch.chips(5, 6, 0.55)
      }
      if (p.worn) {
        q.fill("Spall", "M-9 -3L-6 -9L0 -6L9 -8L6 4L1 9L-3 7Z", "shade")
        q.fill("Void", "M-9 -3L-6 -9L0 -6L8 -8L-1 -1L-3 5ZM6 4L4 12L2 9Z")
        q.line("Shard edges", "M-10 -4L-4 8L4 10M11 -9L9 0M-13 -2L-11 2", 0.8)
      }
    },
  ),
  "wall-stain": city(
    "Damp plaster with a tide mark and peeling flakes",
    122,
    88,
    { seed, spread: range(0.5, 0.88, 1) },
    (p, v) => {
      const q = p.at(61, 44, Number(v.spread), 1)
      function bloom(radius: number) {
        return (
          row(65, (i) => {
            const a = (i * Math.PI) / 32
            const r = radius * (0.66 + 0.18 * p.random() + 0.12 * Math.sin(5 * a) + 0.08 * Math.cos(3 * a))
            return `${i ? "L" : "M"}${r * Math.cos(a)} ${r * 0.68 * Math.sin(a)}`
          }) + "Z"
        )
      }
      q.fill("Damp", bloom(54), "tone")
      q.fill("Seep", bloom(40), "shade")
      q.line("Tide line", bloom(56), 0.65, "shade")
      q.fill(
        "Plaster flakes",
        row(32, () => {
          const x = p.random() * 76 - 38,
            y = p.random() * 39 - 20,
            r = 1 + 5 * p.random()
          return `M${x} ${y}L${x + r} ${y - 0.3 - r * p.random()}L${x + 0.6 * r} ${y}L${x + 1} ${y + 1}Z`
        }),
        "paper",
      )
      for (let i = 0; i < 6; i++)
        q.fill(
          "Spots",
          row(7, () => oval(p.random() * 108 - 54, p.random() * 69 - 34, 0.3 + p.random())),
        )
      if (p.worn) {
        q.fill(
          "Exposed wall",
          "M-36 9L-21 6L-19 1L-12 2L4 -9L16 -7L21 -13L33 -15L22 -3L13 -2L12 0L8 -1L-10 12L-21 11L-25 15Z",
        )
        q.fill("Peeling plaster", "M-34 9L-12 4L-1 -1L-11 7L-5 5L-15 10L-24 9ZM11 -5L26 -11L19 -6Z", "paper")
      }
    },
  ),
  "weathering-streak": city(
    "Rain runoff and rust streaks below a seam or fastener",
    72,
    142,
    { seed, flow: choice("drip", "wash", "soot") },
    (p, v) => {
      const wash = v.flow === "wash"
      const soot = v.flow === "soot"
      p.fill(
        "Runoff",
        row(wash ? 18 : 10, (i) => {
          const x = 5 + p.random() * 56
          const h = i ? 14 + (1 - Math.abs(x - 33) / 40) * p.random() * 108 : 130
          const w = wash ? 8 : 2 + p.random() * 3
          return `M${x} 4L${x + w} 2L${x + w * 0.6} ${h * 0.42}L${x + w / 2} ${h}L${x} ${h * 0.4}Z`
        }),
        soot ? "shade" : "tone",
      )
      p.fill("Leaking seam", "M2 3L25 2L37 4L70 2L48 7L42 21L41 7L34 10L32 31L30 9L21 8L18 16L17 7Z")
      p.fill(
        "Channels",
        row(7, (i) => {
          const x = 10 + i * 7,
            h = 18 + 96 * p.random()
          return `M${x} 6L${x + 1.4} 5L${x + 0.4} ${h}Z` + oval(x + 0.4, h + 1, 0.85, 2)
        }),
        soot ? "ink" : "shade",
      )
      p.line("Dry breaks", "M22 7L21 24M33 12L34 50M46 9L45 22M34 54L34 59", 0.83, "paper")
      if (p.worn)
        for (let i = 0; i < 4; i++)
          p.fill(
            "Rust freckles",
            row(8, () => oval(4 + p.random() * 63, 8 + p.random() ** 2 * 79, 0.4 + p.random(), 1.4)),
          )
    },
  ),
}
