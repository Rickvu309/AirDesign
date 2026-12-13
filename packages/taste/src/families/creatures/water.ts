import { choice, creature, flag, mirror, moved, place, range, seed, taper, type Spot } from "./ink.js"
import { along } from "./limbs.js"

const ring = (x: number, y: number, r: number) =>
  `M${x - r} ${y}A${r} ${r} 0 1 0 ${x + r} ${y}A${r} ${r} 0 1 0 ${x - r} ${y}Z`

export const water = {
  koi: creature(
    "A koi seen from above, body bending, with flowing fins and scale pattern",
    [164, 56],
    { pattern: choice("kohaku", "showa", "ogon"), bend: range(-1, 0.5, 1), flow: range(0, 0.6, 1), seed },
    (pen, v) => {
      const bend = Number(v.bend),
        flow = Number(v.flow)
      const spine: Spot[] = Array.from({ length: 9 }, (_, i) => {
        const t = i / 8
        return [48 - t * 92, bend * 16 * Math.sin(t * Math.PI * 0.9) * t]
      })
      const tip = spine[8]!,
        before = spine[7]!
      const a = (Math.atan2(tip[1] - before[1], tip[0] - before[0]) * 180) / Math.PI
      const tail = place(tip[0], tip[1], 1, a)
      const lobe = (side: number) =>
        moved(
          `M-2 ${side * 1.6}C8 ${side * 4} 16 ${side * (10 + flow * 6)} ${26 + flow * 8} ${side * (18 + flow * 6)}C${22 + flow * 6} ${side * 8} 18 ${side * 3} ${20 + flow * 6} 0L-2 0Z`,
          tail,
        )
      pen.body("Tail", lobe(1) + lobe(-1), "tone", 1.2)
      pen.line(
        "Fin rays",
        moved(
          `M2 1L${20 + flow * 6} ${13 + flow * 4}M2 -1L${20 + flow * 6} ${-13 - flow * 4}M4 2L16 6M4 -2L16 -6M2 0.6L18 2M2 -0.6L18 -2`,
          tail,
        ),
        0.4,
      )
      const fin = (side: number) => {
        const [x, y] = spine[1]!
        const [px, py] = spine[4]!
        return (
          moved(
            `M0 0C3 ${side * 9} -2 ${side * (14 + flow * 3)} -11 ${side * (15 + flow * 3)}C-9 ${side * 8} -9 ${side * 4} -8 0Z`,
            place(x - 2, y + side * 9, 1, bend * 8),
          ) +
          moved(
            `M0 0C2 ${side * 5} -2 ${side * 8} -7 ${side * 9}C-6 ${side * 5} -6 ${side * 2} -5 0Z`,
            place(px, py + side * 7, 1, bend * 12),
          )
        )
      }
      pen.body("Pectoral fins", fin(1) + fin(-1), "tone", 1)
      const outline = taperBody(spine)
      pen.body("Body", outline, v.pattern === "ogon" ? "tone" : "paper", 1.6)
      if (v.pattern !== "ogon") {
        const s = sides(spine)
        const blob = (i: number, side: number, r: number) => {
          const { c, n, w } = s[i]!
          const k = pen.random(0.7, 1)
          const x = c[0] + n[0] * side * w * 0.3,
            y = c[1] + n[1] * side * w * 0.3
          const h = Math.min(r, w * 0.75) * k
          return `M${(x - r).toFixed(2)} ${y.toFixed(2)}C${(x - r).toFixed(2)} ${(y - h).toFixed(2)} ${(x + r).toFixed(2)} ${(y - h * 1.2).toFixed(2)} ${(x + r).toFixed(2)} ${y.toFixed(2)}C${(x + r * 0.6).toFixed(2)} ${(y + h).toFixed(2)} ${(x - r).toFixed(2)} ${(y + h * 0.8).toFixed(2)} ${(x - r).toFixed(2)} ${y.toFixed(2)}Z`
        }
        pen.fill("Patches", blob(2, 1, 9) + blob(6, -1, 10) + blob(10, 1, 7), "shade")
        if (v.pattern === "showa") pen.fill("Sumi", blob(4, -1, 5) + blob(8, 1, 6) + blob(12, -1, 4))
      }
      const scales = along(spine.slice(1, 7), 10)
        .map(([x, y], i) =>
          [-1, 0, 1]
            .map((row) => {
              const w = 9 - Math.abs(i - 3) * 0.6
              const yy = y + row * w * 0.55
              return `M${(x + 1.6).toFixed(2)} ${(yy - 2.2).toFixed(2)}Q${(x - 1.6).toFixed(2)} ${yy.toFixed(2)} ${(x + 1.6).toFixed(2)} ${(yy + 2.2).toFixed(2)}`
            })
            .join(""),
        )
        .join("")
      pen.line("Scales", scales, 0.4, v.pattern === "ogon" ? "paper" : "ink")
      pen.line("Dorsal fin", taperLine(along(spine.slice(2, 6), 6)), 0.6)
      const [hx, hy] = spine[0]!
      pen.fill("Eyes", ring(hx - 4, hy - 6.4, 1.5) + ring(hx - 4, hy + 6.4, 1.5))
      pen.line("Barbels", `M${hx} ${hy - 2}q4 -3 5 -7M${hx} ${hy + 2}q4 3 5 7`, 0.6)
      pen.fill(
        "Shine",
        taper(
          [
            [hx - 4, hy - 2],
            [hx - 14, hy - 3],
            [hx - 26, hy - 2],
          ],
          1.2,
        ),
        "paper",
      )
    },
  ),
  goldfish: creature(
    "A round goldfish with a big eye, small mouth and a flowing veil tail",
    [100, 72],
    { tail: choice("veil", "fan"), tone: choice("light", "dark"), bubbles: flag(true), flow: range(-1, 0.3, 1) },
    (pen, v) => {
      const flow = Number(v.flow),
        body = v.tone === "dark" ? "shade" : "tone"
      const veil = v.tail === "veil"
      const sway = (d: string) => moved(d, (x, y) => [x, y + flow * ((x + 20) / 30) ** 2 * 3])
      pen.body(
        "Tail",
        sway(
          veil
            ? "M-20 -2C-30 -20 -40 -34 -50 -32C-46 -22 -46 -10 -42 -2C-48 4 -50 18 -44 34C-36 30 -28 16 -20 6Z"
            : "M-20 -2C-28 -14 -36 -22 -46 -24C-42 -14 -42 -6 -38 0C-42 6 -42 14 -46 24C-36 22 -28 14 -20 4Z",
        ),
        "paper",
        1.4,
      )
      pen.line(
        "Tail rays",
        sway(
          veil
            ? "M-22 -2Q-34 -16 -46 -28M-22 0Q-36 -6 -44 -10M-22 2Q-36 10 -44 16M-22 4Q-32 18 -42 30"
            : "M-22 -2Q-32 -12 -42 -20M-22 2Q-32 12 -42 20M-22 0L-38 0",
        ),
        0.5,
      )
      pen.body("Dorsal fin", "M-8 -22C-4 -36 10 -36 18 -22Z", "paper", 1.2)
      pen.line("Dorsal rays", "M-4 -24L0 -32M4 -24L6 -32M10 -23L12 -30", 0.5)
      pen.body(
        "Body",
        "M30 -2C30 -18 16 -26 0 -26C-16 -26 -24 -14 -24 0C-24 14 -14 24 2 24C18 24 30 14 30 -2Z",
        body,
        1.6,
      )
      pen.line(
        "Scales",
        [-12, -4, 4, 12]
          .map((x) => [-12, -4, 4, 12].map((y) => `M${x + 2} ${y - 3}Q${x - 2} ${y} ${x + 2} ${y + 3}`).join(""))
          .join(""),
        0.45,
        "paper",
      )
      pen.fill("Belly light", "M-16 12C-6 20 10 22 22 14C12 18 -4 18 -16 12Z", "paper")
      pen.line("Gill", "M14 -14Q8 -2 14 12", 0.8)
      pen.body("Fin", "M4 8C0 16 -6 22 -12 22C-8 16 -6 10 -2 6Z", "paper", 1)
      pen.body("Eye", ring(20, -6, 5.4), "paper", 1.2)
      pen.fill("Pupil", ring(21, -6, 3.4))
      pen.fill("Glint", ring(19.6, -7.6, 1.2) + ring(23, -4, 0.5), "paper")
      pen.body("Mouth", "M29 2Q32 0 32 4Q32 8 29 6Z", "paper", 0.9)
      pen.fill(
        "Shine",
        taper(
          [
            [-6, -20],
            [4, -22],
            [12, -20],
          ],
          1.6,
        ),
        "paper",
      )
      if (v.bubbles) pen.body("Bubbles", ring(38, -10, 3) + ring(42, -22, 2.2) + ring(39, -32, 1.4), "paper", 0.8)
    },
  ),
  frog: creature(
    "A plump frog sitting or leaping, big eyes and a wide mouth, croak sac option",
    [92, 92],
    {
      pose: choice("sit", "leap"),
      mood: choice("calm", "croak", "smug"),
      skin: choice("spotted", "plain", "dark"),
      seed,
    },
    (pen, v) => {
      const skin = v.skin === "dark" ? "shade" : v.skin === "plain" ? "paper" : "tone"
      const leap = v.pose === "leap"
      if (leap) {
        const legs = "M-14 10C-24 18 -34 30 -40 42L-46 44L-38 46L-34 40C-28 30 -20 22 -8 16Z"
        pen.body("Hind legs", legs + mirror(legs), skin, 1.4)
        pen.line("Webbing", "M-44 44L-42 40M-38 46L-38 41M44 44L42 40M38 46L38 41", 0.6)
      } else {
        const haunch = "M-14 4C-30 0 -40 10 -38 22C-36 30 -24 32 -14 28Z"
        pen.body("Haunches", haunch + mirror(haunch), skin, 1.4)
        const foot = "M-38 30L-46 32L-42 34L-46 37L-36 36L-28 32Z"
        pen.body("Feet", foot + mirror(foot), skin, 1.1)
      }
      pen.body(
        "Body",
        "M-26 4C-28 -12 -18 -22 0 -22C18 -22 28 -12 26 4C24 18 14 28 0 28C-14 28 -24 18 -26 4Z",
        skin,
        1.6,
      )
      if (v.skin === "spotted")
        pen.fill(
          "Spots",
          Array.from({ length: 7 }, () => ring(pen.random(-18, 18), pen.random(-18, 4), pen.random(1.4, 3))).join(""),
          "shade",
        )
      pen.body("Belly", "M-14 8C-14 20 -6 26 0 26C6 26 14 20 14 8C8 12 -8 12 -14 8Z", "paper", 0.8)
      pen.line("Belly texture", "M-8 16l1 0M-3 19l1 0M3 17l1 0M8 15l1 0M0 22l1 0", 0.8)
      if (v.mood === "croak") pen.body("Croak sac", "M-12 6C-14 22 -6 30 0 30C6 30 14 22 12 6Z", "paper", 1.2)
      const arm = leap
        ? "M-16 10C-24 4 -30 -6 -34 -16L-38 -20L-30 -18Z"
        : "M-16 12C-20 20 -20 28 -18 34L-24 38L-14 36L-12 30Z"
      pen.body("Arms", arm + mirror(arm), skin, 1.3)
      const eye = "M-20 -22C-24 -32 -16 -40 -9 -36C-4 -33 -6 -24 -10 -20Z"
      pen.body("Eye bumps", eye + mirror(eye), skin, 1.5)
      const iris = v.mood === "smug" ? "M-19 -28L-9 -28Q-10 -24 -14 -23Q-18 -24 -19 -28Z" : ring(-14, -28, 4)
      pen.fill("Eyes", iris + mirror(iris), "paper")
      pen.fill("Pupils", ring(-13, -27.6, 2.2) + ring(13, -27.6, 2.2))
      pen.fill("Glints", ring(-12.2, -28.6, 0.8) + ring(13.8, -28.6, 0.8), "paper")
      if (v.mood === "smug")
        pen.fill(
          "Lids",
          taper(
            [
              [-20, -29],
              [-14, -30],
              [-8, -28],
            ],
            1.6,
          ) +
            mirror(
              taper(
                [
                  [-20, -29],
                  [-14, -30],
                  [-8, -28],
                ],
                1.6,
              ),
            ),
        )
      pen.fill(
        "Mouth",
        v.mood === "smug"
          ? taper(
              [
                [-18, -4],
                [0, -1],
                [16, -8],
                [20, -12],
              ],
              1.6,
            )
          : taper(
              [
                [-20, -6],
                [-10, -1],
                [0, 0],
                [10, -1],
                [20, -6],
              ],
              1.8,
            ),
      )
      pen.fill("Nostrils", ring(-3, -12, 0.8) + ring(3, -12, 0.8))
      pen.fill(
        "Contour weight",
        taper(
          [
            [24, 6],
            [18, 20],
            [4, 28],
            [-10, 27],
          ],
          2.4,
          0.2,
          0.1,
        ),
      )
    },
  ),
}

const girth = (t: number) =>
  t < 0.34 ? 3 + 16 * Math.sin((Math.min(1, (t + 0.06) / 0.4) * Math.PI) / 2) : 19 - ((t - 0.34) / 0.66) ** 0.7 * 16

function sides(spine: readonly Spot[]) {
  const p = along(spine, 16)
  return p.map((c, i) => {
    const a = p[Math.max(i - 1, 0)]!,
      b = p[Math.min(i + 1, p.length - 1)]!
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    const n: Spot = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l]
    const w = girth(i / (p.length - 1))
    return { c, n, w }
  })
}

function taperBody(spine: readonly Spot[]) {
  const s = sides(spine)
  const f = (k: number) =>
    s.map(({ c, n, w }) => `${(c[0] + n[0] * w * k).toFixed(2)} ${(c[1] + n[1] * w * k).toFixed(2)}`)
  const left = f(1),
    right = f(-1).reverse()
  const head = s[0]!.c
  return `M${right[right.length - 1]}Q${(head[0] + 8).toFixed(2)} ${head[1].toFixed(2)} ${left[0]}L${left.slice(1).join("L")}L${right.join("L")}Z`
}

const taperLine = (points: readonly Spot[]) => "M" + points.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join("L")
