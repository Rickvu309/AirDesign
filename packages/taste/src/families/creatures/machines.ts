import { choice, creature, flag, mirror, moved, place, range, taper, type Pen } from "./ink.js"

const ring = (x: number, y: number, r: number, h = r) =>
  `M${x - r} ${y}A${r} ${h} 0 1 0 ${x + r} ${y}A${r} ${h} 0 1 0 ${x - r} ${y}Z`
const box = (x: number, y: number, w: number, h: number, r = 0) =>
  r
    ? `M${x + r} ${y}L${x + w - r} ${y}Q${x + w} ${y} ${x + w} ${y + r}L${x + w} ${y + h - r}Q${x + w} ${y + h} ${x + w - r} ${y + h}L${x + r} ${y + h}Q${x} ${y + h} ${x} ${y + h - r}L${x} ${y + r}Q${x} ${y} ${x + r} ${y}Z`
    : `M${x} ${y}L${x + w} ${y}L${x + w} ${y + h}L${x} ${y + h}Z`
const rivets = (points: readonly (readonly [number, number])[], r = 1) => points.map(([x, y]) => ring(x, y, r)).join("")

function segment(
  pen: Pen,
  x: number,
  y: number,
  angle: number,
  length: number,
  width: number,
  paint: "paper" | "tone" | "shade",
) {
  const move = place(x, y, 1, angle)
  pen.body("Finger", moved(box(-width / 2, -width / 2, length + width / 2, width, width * 0.4), move), paint, 1.3)
  pen.fill("Knuckle", moved(ring(0, 0, width * 0.22), move))
  pen.line("Plate seam", moved(`M${length * 0.55} ${-width / 2}L${length * 0.55} ${width / 2}`, move), 0.5)
  const t = (angle * Math.PI) / 180
  return [x + length * Math.cos(t), y + length * Math.sin(t)] as const
}

export const machines = {
  "small-robot": creature(
    "A small round robot with a screen face, antenna and stubby arms",
    [92, 108],
    {
      mood: choice("happy", "alert", "sad", "off"),
      base: choice("legs", "treads"),
      antenna: flag(true),
      worn: flag(false),
    },
    (pen, v) => {
      if (v.antenna) {
        pen.line("Antenna", "M0 -42L0 -52Q4 -54 6 -50", 1.4)
        pen.body("Antenna tip", ring(6, -51, 3), v.mood === "off" ? "tone" : "paper", 1.1)
      }
      if (v.base === "treads") {
        pen.body("Treads", box(-26, 34, 52, 18, 9), "shade", 1.6)
        pen.body("Wheels", ring(-16, 43, 5) + ring(0, 43, 5) + ring(16, 43, 5), "paper", 1)
        pen.fill("Hubs", ring(-16, 43, 1.6) + ring(0, 43, 1.6) + ring(16, 43, 1.6))
      } else {
        pen.body("Legs", box(-16, 30, 8, 18, 2) + box(8, 30, 8, 18, 2), "tone", 1.3)
        pen.body("Feet", box(-22, 46, 18, 8, 4) + box(4, 46, 18, 8, 4), "paper", 1.5)
      }
      const arm = "M-24 4C-34 6 -40 14 -40 24"
      pen.line("Arms", arm + mirror(arm), 4.4)
      pen.line("Arm light", arm + mirror(arm), 1.6, "paper")
      const claw = "M-44 24Q-46 32 -40 34L-38 30Q-42 28 -40 24ZM-36 24Q-34 32 -40 34L-41 30Q-38 28 -40 24Z"
      pen.body("Claws", claw + mirror(claw), "paper", 1)
      pen.body("Body", "M-24 0C-26 14 -22 30 -14 34L14 34C22 30 26 14 24 0Z", "paper", 1.7)
      pen.fill("Body shade", "M18 0C22 14 20 28 12 34L14 34C22 30 26 14 24 0Z", "tone")
      pen.body("Chest panel", box(-10, 8, 20, 14, 3), "tone", 1)
      pen.fill("Lights", ring(-5, 15, 1.8) + ring(0, 15, 1.8) + ring(5, 15, 1.8), v.mood === "off" ? "shade" : "paper")
      pen.line("Lights rim", ring(-5, 15, 1.8) + ring(0, 15, 1.8) + ring(5, 15, 1.8), 0.5)
      pen.body("Neck", box(-6, -4, 12, 6), "shade", 1.2)
      pen.body("Head", "M-30 -24C-30 -40 30 -40 30 -24L30 -12C30 -2 22 0 0 0C-22 0 -30 -2 -30 -12Z", "paper", 1.8)
      pen.fill("Head shade", "M24 -34C28 -30 30 -26 30 -20L30 -12C30 -4 26 -1 18 0C24 -4 26 -10 26 -16Z", "tone")
      pen.body("Screen", box(-22, -30, 44, 24, 8), v.mood === "off" ? "shade" : "ink", 1)
      pen.fill("Screen glare", "M-18 -28L-8 -28L-16 -10L-20 -10Z", "tone")
      pen.fill("Ears", box(-34, -24, 4, 12, 1) + box(30, -24, 4, 12, 1), "shade")
      const face: Record<string, string> = {
        happy:
          taper(
            [
              [-14, -16],
              [-10, -22],
              [-6, -16],
            ],
            2.4,
            0.4,
            0.4,
          ) +
          taper(
            [
              [6, -16],
              [10, -22],
              [14, -16],
            ],
            2.4,
            0.4,
            0.4,
          ) +
          "M-5 -12Q0 -8 5 -12L4 -11Q0 -9 -4 -11Z",
        alert: ring(-10, -18, 4) + ring(10, -18, 4) + "M-3 -10L3 -10L3 -9L-3 -9Z",
        sad:
          taper(
            [
              [-15, -20],
              [-10, -17],
              [-5, -18],
            ],
            2.2,
          ) +
          taper(
            [
              [5, -18],
              [10, -17],
              [15, -20],
            ],
            2.2,
          ) +
          "M-5 -9Q0 -13 5 -9L4 -10Q0 -12 -4 -10Z" +
          "M-12 -14Q-11 -11 -12 -10Q-13 -11 -12 -14Z",
        off: "M-14 -18L-6 -18L-6 -17L-14 -17ZM6 -18L14 -18L14 -17L6 -17Z",
      }
      pen.fill("Screen face", face[String(v.mood)] ?? face.happy!, v.mood === "off" ? "ink" : "paper")
      if (v.mood === "alert") pen.fill("Pupils", ring(-10, -18, 1.8) + ring(10, -18, 1.8))
      pen.fill(
        "Bolts",
        rivets([
          [-26, -20],
          [26, -20],
          [-20, 4],
          [20, 4],
        ]),
      )
      if (v.worn) {
        pen.line("Scratches", "M-18 12L-12 6M-16 16L-10 10M14 24L20 18M-26 -32L-20 -36", 0.6)
        pen.fill("Dent", "M10 26Q14 22 18 26Q14 28 10 26Z", "shade")
      }
    },
  ),
  "mech-head": creature(
    "An armored mech head with a crest fin, visor eyes, vents and panel lines",
    [76, 104],
    {
      visor: choice("twin", "mono", "slit"),
      crest: choice("fin", "horns", "none"),
      damage: flag(false),
      look: range(-1, 0, 1),
    },
    (pen, v) => {
      const k = Number(v.look) * 6
      const shift = (d: string) => moved(d, (x, y) => [x + k * (1 - Math.abs(x) / 40), y])
      if (v.crest === "fin") pen.body("Crest", shift("M-3 -28L-34 -50L-12 -22ZM3 -28L34 -50L12 -22Z"), "paper", 1.4)
      if (v.crest === "horns")
        pen.body(
          "Horns",
          shift(
            "M-18 -30C-24 -40 -26 -48 -22 -52C-18 -46 -14 -38 -10 -32ZM18 -30C24 -40 26 -48 22 -52C18 -46 14 -38 10 -32Z",
          ),
          "shade",
          1.4,
        )
      pen.body(
        "Cheek guards",
        shift("M-30 -4L-37 4L-34 22L-24 24Z" + mirror("M-30 -4L-37 4L-34 22L-24 24Z")),
        "tone",
        1.6,
      )
      pen.line("Cheek vents", shift("M-33 6L-29 6M-33 11L-28 11M-32 16L-27 16M33 6L29 6M33 11L28 11M32 16L27 16"), 1)
      pen.body("Helmet", shift("M0 -38L22 -32L32 -14L30 4L24 10L-24 10L-30 4L-32 -14L-22 -32Z"), "paper", 1.8)
      pen.fill("Plane shade", shift("M22 -32L32 -14L30 4L24 10L18 10L24 -4L24 -18Z"), "tone")
      pen.line("Panel lines", shift("M0 -38L0 -22M-22 -32L-14 -18M22 -32L14 -18M-30 -6L-20 -6M30 -6L20 -6"), 0.7)
      pen.fill("Forehead gem", shift("M-5 -24L5 -24L0 -16Z"), "shade")
      pen.body("Visor band", shift("M-24 -14L24 -14L22 -2L-22 -2Z"), "ink", 1.2)
      const eyes: Record<string, string> = {
        twin: "M-20 -12L-6 -10L-7 -5L-19 -6ZM20 -12L6 -10L7 -5L19 -6Z",
        mono: ring(k * 0.6, -8, 4.4, 3.4),
        slit: "M-22 -9L22 -9L22 -7L-22 -7Z",
      }
      pen.fill("Visor eyes", shift(eyes[String(v.visor)] ?? eyes.twin!), "paper")
      pen.line(
        "Visor glow",
        shift(v.visor === "mono" ? "M-10 -8L-6 -8M6 -8L10 -8" : "M-18 -10L-14 -9.6M14 -9.6L18 -10"),
        0.5,
        "tone",
      )
      pen.body("Mouth guard", shift("M-14 10L14 10L10 30L-10 30Z"), "paper", 1.6)
      pen.line("Grille", shift("M-10 14L10 14M-9 18L9 18M-8 22L8 22M-7 26L7 26"), 1.1)
      pen.fill("Guard shade", shift("M10 10L14 10L10 30L8 30Z"), "shade")
      pen.body("Neck", shift(box(-12, 30, 24, 14)), "shade", 1.4)
      pen.line("Neck ribs", shift("M-12 34L12 34M-12 38L12 38"), 0.7, "paper")
      pen.fill(
        "Rivets",
        shift(
          rivets(
            [
              [-26, 4],
              [26, 4],
              [-16, -28],
              [16, -28],
              [-8, 27],
              [8, 27],
            ],
            0.9,
          ),
        ),
      )
      pen.fill(
        "Edge light",
        shift(
          taper(
            [
              [-22, -31],
              [-29, -16],
              [-28, 0],
            ],
            1.4,
            0.1,
            0.1,
          ),
        ),
        "tone",
      )
      if (v.damage) {
        pen.fill("Crack", shift("M10 -36L14 -26L8 -22L16 -12L12 -12L6 -22L10 -26Z"))
        pen.line("Wires", shift("M-36 28Q-38 36 -32 40M-34 28Q-30 34 -36 42"), 0.8)
        pen.fill("Scorch", shift("M-30 -10Q-24 -16 -20 -10Q-26 -6 -30 -10Z"), "shade")
      }
    },
  ),
  "mech-hand": creature(
    "An armored mech hand with jointed plated fingers, open, fisted or pointing",
    [84, 126],
    {
      grip: choice("open", "fist", "point"),
      damage: flag(false),
      pistons: flag(true),
      plating: choice("light", "dark"),
    },
    (pen, v) => {
      const paint = v.plating === "dark" ? "shade" : "paper"
      const grip = String(v.grip)
      if (v.pistons) {
        pen.body("Pistons", box(-29, 22, 7, 30, 2) + box(22, 22, 7, 30, 2), "tone", 1)
        pen.line("Piston rods", "M-25.5 22L-25.5 8M25.5 22L25.5 8", 2.2)
      }
      pen.body("Wrist", box(-22, 34, 44, 22, 4), paint === "paper" ? "tone" : "shade", 1.7)
      pen.line("Wrist bands", "M-22 40L22 40M-22 48L22 48", 0.8)
      const curled = (i: number) => grip === "fist" || (grip === "point" && i > 0)
      const fingers = [
        { x: -18, a: -100, l: [18, 13, 10], w: 8.4 },
        { x: -6, a: -93, l: [20, 15, 11], w: 9 },
        { x: 6, a: -87, l: [19, 14, 10], w: 8.8 },
        { x: 17, a: -80, l: [15, 11, 9], w: 8 },
      ]
      const finger = (f: (typeof fingers)[number], i: number) => {
        let at: readonly [number, number] = curled(i) ? [f.x, -16] : [f.x, -14]
        let a = f.a
        const lengths = curled(i) ? [8, 12, 9] : f.l
        lengths.forEach((l, j) => {
          a += curled(i) ? [0, 160, 30][j]! : 0
          at = segment(pen, at[0], at[1], a, l, f.w * (1 - j * 0.08), paint)
        })
        pen.fill("Fingertip", moved(ring(0, 0, f.w * 0.3), place(at[0], at[1])), "shade")
      }
      fingers.forEach((f, i) => !curled(i) && finger(f, i))
      pen.body("Palm", "M-24 -16L24 -18L26 10L22 34L-22 34L-26 10Z", paint, 1.9)
      pen.fill("Palm shade", "M18 -18L24 -18L26 10L22 34L16 34L20 8Z", paint === "paper" ? "tone" : "ink")
      pen.line("Palm plates", "M-24 -4L24 -6M-8 -16L-10 34M10 -18L8 34", 0.7)
      pen.fill(
        "Rivets",
        rivets(
          [
            [-18, 0],
            [0, -1],
            [18, -2],
            [-18, 26],
            [18, 26],
          ],
          1,
        ),
      )
      fingers.forEach((f, i) => curled(i) && finger(f, i))
      const thumb = grip === "open" ? -150 : grip === "fist" ? -40 : -70
      let at: readonly [number, number] = [-22, 16]
      ;[12, 10].forEach((l, j) => {
        at = segment(pen, at[0], at[1], thumb + j * (grip === "open" ? 14 : 30), l, 9, paint)
      })
      pen.fill(
        "Edge light",
        taper(
          [
            [-25, -10],
            [-26, 8],
            [-23, 30],
          ],
          1.4,
          0.1,
          0.1,
        ),
        paint === "paper" ? "tone" : "paper",
      )
      if (v.damage) {
        pen.fill("Crack", "M6 0L10 8L4 14L12 24L8 24L0 14L6 8Z")
        pen.line("Sparks", "M30 -2L36 -6M30 4L38 4M28 10L34 14", 0.8)
      }
    },
  ),
}
