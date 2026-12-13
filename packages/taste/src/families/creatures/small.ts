import { choice, creature, flag, mirror, moved, place, range, ribbon, taper, type Spot } from "./ink.js"
import { along } from "./limbs.js"

const ring = (x: number, y: number, r: number) =>
  `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`

export const small = {
  butterfly: creature(
    "A butterfly seen from above, wings open or folding, with patterned veins",
    [108, 88],
    { wings: range(0.2, 1, 1), pattern: choice("swallowtail", "eyespot", "plain"), dark: flag(false) },
    (pen, v) => {
      const k = Number(v.wings),
        tail = v.pattern === "swallowtail",
        wing = v.dark ? "shade" : "paper",
        mark = v.dark ? "paper" : "ink"
      const fold = (d: string) => moved(d, (x, y) => [x * k, y])
      const fore = "M-2 -4C-10 -20 -30 -38 -52 -40C-54 -30 -50 -16 -40 -8C-30 -2 -14 0 -2 -2Z"
      const hind = tail
        ? "M-2 0C-14 2 -30 6 -36 18C-38 26 -32 30 -26 30L-28 44L-20 32C-12 30 -6 20 -2 4Z"
        : "M-2 0C-14 2 -32 8 -36 20C-38 30 -28 34 -18 30C-10 26 -4 16 -2 4Z"
      pen.body("Hind wings", fold(hind + mirror(hind)), wing, 1.4)
      pen.body("Fore wings", fold(fore + mirror(fore)), wing, 1.6)
      const veins =
        "M-3 -3Q-24 -18 -48 -36M-3 -3Q-26 -12 -44 -14M-3 -2Q-22 -4 -36 -6M-3 1Q-18 6 -30 18M-3 2Q-12 10 -20 26"
      pen.line("Veins", fold(veins + mirror(veins)), 0.6, mark)
      const rim =
        taper(
          [
            [-52, -38],
            [-50, -24],
            [-40, -10],
          ],
          3.4,
          0.4,
          0.4,
        ) +
        taper(
          [
            [-36, 16],
            [-34, 26],
            [-24, 30],
          ],
          3,
          0.4,
          0.4,
        )
      pen.fill("Wing rims", fold(rim + mirror(rim)), mark)
      const dots = ring(-46, -30, 1.4) + ring(-44, -22, 1.2) + ring(-32, 24, 1.2)
      pen.fill("Rim dots", fold(dots + mirror(dots)), v.dark ? "ink" : "paper")
      if (v.pattern === "eyespot") {
        const eye = ring(-24, 14, 5.4)
        pen.body("Eyespots", fold(eye + mirror(eye)), "shade", 1.1)
        pen.fill("Eyespot pupils", fold(ring(-24, 14, 2.4) + ring(24, 14, 2.4)))
        pen.fill("Eyespot glints", fold(ring(-23, 13, 0.9) + ring(25, 13, 0.9)), "paper")
      }
      if (tail) {
        const band = "M-12 -14Q-24 -22 -30 -32Q-22 -22 -8 -12Z"
        pen.fill("Bands", fold(band + mirror(band)), "tone")
      }
      pen.body("Body", "M0 -10Q3 -6 2 6Q1.4 22 0 26Q-1.4 22 -2 6Q-3 -6 0 -10Z", "ink", 0.8)
      pen.body("Head", ring(0, -11, 2.6), "ink", 0.8)
      pen.line("Antennae", "M-1 -13Q-6 -24 -10 -32M1 -13Q6 -24 10 -32", 0.6)
      pen.fill("Antenna tips", ring(-10, -32, 1.2) + ring(10, -32, 1.2))
      pen.line("Body rings", "M-1.6 8L1.6 8M-1.6 12L1.6 12M-1.4 16L1.4 16", 0.5, "paper")
    },
  ),
  dragonfly: creature(
    "A dragonfly from above with four veined wings and a long ringed tail",
    [94, 94],
    { wings: range(-1, 0, 1), veins: range(2, 4, 7), tint: flag(true) },
    (pen, v) => {
      const lift = Number(v.wings) * 12,
        n = Number(v.veins)
      const wing = (y: number, a: number, l: number) => {
        const move = place(-2, y, 1, a)
        const cells = Array.from({ length: Math.round(n) }, (_, i) => {
          const t = (i + 1) / (Math.round(n) + 1)
          return `M${l * t} ${-5 * Math.sin(Math.PI * t) - 1}L${l * t - 2} ${2.6}`
        }).join("")
        return {
          shape: moved(`M0 -2C${l * 0.3} -7 ${l * 0.8} -7 ${l} -3C${l * 1.02} 2 ${l * 0.7} 4 0 3Z`, move),
          veins: moved(`M2 0L${l * 0.96} -2.6` + cells, move),
          spot: moved(`M${l * 0.84} -4.4L${l * 0.92} -4L${l * 0.9} -2.2L${l * 0.82} -2.6Z`, move),
        }
      }
      const pair = [wing(-24, 180 + 8 - lift, 44), wing(-18, 180 - 16 + lift, 40)]
      const both = (key: "shape" | "veins" | "spot") =>
        pair.map((w) => w[key]).join("") + mirror(pair.map((w) => w[key]).join(""))
      pen.body("Wings", both("shape"), v.tint ? "tone" : "paper", 1)
      pen.line("Wing veins", both("veins"), 0.4)
      pen.fill("Wing spots", both("spot"))
      pen.body(
        "Thorax",
        "M0 -30C5 -30 6 -22 5 -14C4 -8 2 -6 0 -6C-2 -6 -4 -8 -5 -14C-6 -22 -5 -30 0 -30Z",
        "shade",
        1.2,
      )
      const tail = along(
        [
          [0, -6],
          [0, 20],
          [1, 46],
        ] as Spot[],
        9,
      )
      pen.body("Abdomen", taper(tail, 4.6, 1, 0.5), "ink", 0.8)
      pen.line(
        "Tail rings",
        tail
          .slice(1, -1)
          .map(([x, y]) => `M${x - 2} ${y}L${x + 2} ${y}`)
          .join(""),
        0.5,
        "paper",
      )
      pen.body("Eyes", ring(-4, -34, 4) + ring(4, -34, 4), "ink", 0.8)
      pen.fill("Eye shine", ring(-5, -35.4, 1.2) + ring(3, -35.4, 1.2), "paper")
    },
  ),
  bat: creature(
    "A bat with membrane wings spread or folded, fangs and pointed ears",
    [120, 66],
    { spread: range(0.6, 1, 1), mood: choice("calm", "screech"), eyes: choice("dark", "glowing") },
    (pen, v) => {
      const k = Number(v.spread)
      const open = (d: string) =>
        moved(d, (x, y) => [x * (0.35 + 0.65 * k), y * (0.7 + 0.3 * k) - Math.abs(x) * (1 - k) * 0.3])
      const wing =
        "M-6 -6C-16 -14 -30 -24 -42 -26L-60 -10C-54 -10 -50 -6 -48 0C-44 -4 -38 -4 -34 2C-30 -2 -24 -2 -20 4C-16 0 -10 2 -6 6Z"
      pen.body("Wings", open(wing + mirror(wing)), "ink", 1)
      const fingers = "M-8 -4L-42 -26M-42 -26L-48 0M-42 -26L-34 2M-36 -20L-20 4"
      pen.line("Finger bones", open(fingers + mirror(fingers)), 0.6, "paper")
      pen.fill("Thumb claws", open("M-43 -27L-45 -31L-41 -28ZM43 -27L45 -31L41 -28Z"))
      pen.body("Body", "M0 -16C7 -16 9 -8 8 2C7 12 3 18 0 18C-3 18 -7 12 -8 2C-9 -8 -7 -16 0 -16Z", "ink", 1)
      pen.fill(
        "Fur",
        taper(
          [
            [-4, -2],
            [-5, 6],
            [-3, 12],
          ],
          1,
        ) +
          taper(
            [
              [3, -4],
              [4, 4],
              [3, 10],
            ],
            0.8,
          ),
        "paper",
      )
      const ear = "M-4 -14L-9 -30L-1 -17Z"
      pen.body("Ears", ear + mirror(ear), "ink", 1)
      pen.fill("Inner ears", "M-5 -17L-7.6 -26L-3 -18ZM5 -17L7.6 -26L3 -18Z", "shade")
      const glow = v.eyes === "glowing"
      pen.fill("Eyes", "M-5 -10L-1.4 -8.6L-4.4 -7.4ZM5 -10L1.4 -8.6L4.4 -7.4Z", glow ? "paper" : "shade")
      if (glow) pen.line("Eye glow", "M-8 -11L-11 -12M-8 -8L-11 -7M8 -11L11 -12M8 -8L11 -7", 0.6)
      if (v.mood === "screech") {
        pen.fill("Mouth", "M-3 -4Q0 -5 3 -4Q2 1 0 1Q-2 1 -3 -4Z", "shade")
        pen.fill("Fangs", "M-2.4 -4L-1.8 -1.6L-1.2 -4ZM2.4 -4L1.8 -1.6L1.2 -4Z", "paper")
        pen.fill(
          "Screech",
          taper(
            [
              [-14, -18],
              [-20, -22],
              [-26, -26],
            ],
            1.4,
          ) +
            taper(
              [
                [14, -18],
                [20, -22],
                [26, -26],
              ],
              1.4,
            ),
        )
      } else pen.fill("Fangs", "M-2 -4.6L-1.4 -2.4L-0.8 -4.4ZM2 -4.6L1.4 -2.4L0.8 -4.4Z", "paper")
      pen.line("Feet", "M-3 18L-4 23M3 18L4 23", 0.9)
    },
  ),
  snake: creature(
    "A coiled snake with scaled body, raised head and flicking tongue",
    [118, 88],
    { coil: range(0.6, 1, 1.4), strike: flag(false), pattern: choice("bands", "diamonds", "plain") },
    (pen, v) => {
      const c = Number(v.coil),
        strike = Boolean(v.strike)
      const path: Spot[] = Array.from({ length: 22 }, (_, i) => {
        const t = i / 21
        const a = t * Math.PI * 3.2
        const r = (34 - t * 24) * c * 0.9
        return [r * Math.cos(a) * 1.1 - 2, 26 + r * Math.sin(a) * 0.42 - t * 10]
      })
      const neck: Spot[] = strike
        ? [path[21]!, [6, -6], [22, -22], [36, -30]]
        : [path[21]!, [4, -10], [0, -26], [8, -34]]
      const body = path.concat(neck.slice(1))
      const q = along(body, 30)
      const width = (i: number) => 2.4 + 8.6 * Math.sqrt(i / 29) - (i > 26 ? (i - 26) * 1.6 : 0)
      const skin = v.pattern === "plain" ? "tone" : "paper"
      for (const [from, to] of [
        [0, 9],
        [8, 16],
        [15, 23],
        [22, 29],
      ] as const) {
        const part = q.slice(from, to + 1)
        pen.body(
          "Coil",
          ribbon(
            part,
            part.map((_, i) => width(from + i)),
          ),
          skin,
          1.5,
        )
      }
      const p = q.slice().reverse()
      if (v.pattern !== "plain") {
        const marks = p
          .filter((_, i) => i % 3 === 1 && i < 27)
          .map(([x, y]) =>
            v.pattern === "bands"
              ? `M${x - 3} ${y - 2.6}L${x + 3} ${y - 2.6}L${x + 2} ${y + 2.6}L${x - 2} ${y + 2.6}Z`
              : `M${x} ${y - 3}L${x + 3} ${y}L${x} ${y + 3}L${x - 3} ${y}Z`,
          )
          .join("")
        pen.fill("Markings", marks, "shade")
      }
      pen.line(
        "Belly scales",
        p
          .slice(2, 26)
          .map(([x, y]) => `M${x - 1.6} ${y + 2.6}L${x + 1.6} ${y + 2.6}`)
          .join(""),
        0.4,
      )
      const [hx, hy] = neck[neck.length - 1]!
      const a = strike ? -20 : 10
      const head = place(hx, hy, 1, a)
      pen.body(
        "Head",
        moved("M-6 -5C0 -8 8 -7 12 -3C14 0 12 4 8 5C2 6 -4 5 -6 3Z", head),
        v.pattern === "plain" ? "tone" : "paper",
        1.4,
      )
      pen.fill("Eye", moved("M4 -3.4L7 -3L5 -1.4Z", head))
      pen.fill("Head marks", moved("M-4 -4L2 -6L0 -2Z", head), "shade")
      pen.line("Tongue", moved(strike ? "M13 1L20 2L23 0M20 2L23 4" : "M13 1L18 1L21 -1M18 1L21 3", head), 0.7)
      if (strike) pen.fill("Fangs", moved("M7 4L8 8L9 4Z", head), "paper")
    },
  ),
}
