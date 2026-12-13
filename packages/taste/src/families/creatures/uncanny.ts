import { choice, creature, flag, mirror, moved, range, seed, taper } from "./ink.js"

const ring = (x: number, y: number, r: number, h = r) =>
  `M${x - r} ${y}A${r} ${h} 0 1 0 ${x + r} ${y}A${r} ${h} 0 1 0 ${x - r} ${y}Z`

export const uncanny = {
  yurei: creature(
    "A yurei ghost in a white robe, hair over the face, long sleeves, fading hem",
    [78, 144],
    {
      hair: choice("veiled", "parted"),
      arms: choice("raised", "hanging"),
      fade: range(0, 0.6, 1),
      headband: flag(true),
      seed,
    },
    (pen, v) => {
      const fade = Number(v.fade),
        raised = v.arms === "raised"
      const hem = 70 - fade * 30
      pen.fill(
        "Back hair",
        "M-16 -60C-26 -58 -30 -44 -28 -26C-30 -6 -34 14 -30 30C-24 22 -20 10 -18 -4L-16 -40Z" +
          mirror("M-16 -60C-26 -58 -30 -44 -28 -26C-30 -6 -34 14 -30 30C-24 22 -20 10 -18 -4L-16 -40Z"),
      )
      pen.body(
        "Robe",
        `M-14 -40C-22 -36 -28 -20 -30 0C-32 20 -32 ${hem - 20} -30 ${hem}C-20 ${hem - 6} -10 ${hem + 2} 0 ${hem - 4}C10 ${hem + 2} 20 ${hem - 6} 30 ${hem}C32 ${hem - 20} 32 20 30 0C28 -20 22 -36 14 -40Z`,
        "paper",
        1.5,
      )
      pen.line("Collar", "M-12 -40L6 -6M12 -40L-4 -16", 1.1)
      pen.fill("Sash", "M-27 0Q0 6 27 0L28 8Q0 14 -28 8Z", "tone")
      pen.line(
        "Robe folds",
        `M-20 14Q-22 ${hem * 0.5 + 10} -18 ${hem - 6}M-6 16Q-8 ${hem * 0.5 + 10} -4 ${hem - 4}M12 14Q14 ${hem * 0.5 + 10} 10 ${hem - 6}M24 12Q26 30 24 ${hem - 10}`,
        0.6,
      )
      const wisps = Array.from({ length: 7 }, (_, i) => {
        const x = -26 + i * 8.6 + pen.random(-2, 2)
        const reach = 6 + fade * 30 * pen.random(0.5, 1)
        return taper(
          [
            [x, hem - 6],
            [x + pen.random(-4, 4), hem - 6 + reach * 0.5],
            [x + pen.random(-6, 6), Math.min(74, hem - 6 + reach)],
          ],
          2.4,
          0.8,
          0.05,
        )
      }).join("")
      pen.fill("Fading hem", wisps, "tone")
      const sleeve = raised
        ? "M-14 -34C-28 -30 -36 -18 -38 -8L-34 22C-28 14 -22 2 -18 -6L-6 -14Z"
        : "M-14 -34C-26 -28 -32 -14 -34 0L-36 40C-28 34 -22 22 -20 10L-14 -10Z"
      pen.body("Sleeves", sleeve + mirror(sleeve), "paper", 1.4)
      pen.line("Sleeve folds", raised ? "M-32 -4L-30 14M32 -4L30 14" : "M-30 4L-31 30M30 4L31 30", 0.6)
      const hand = raised
        ? "M-8 -14C-6 -10 -4 -2 -6 4L-8 -2L-9 6L-11 -2L-12 4L-13 -6Z"
        : "M-34 38C-34 44 -32 50 -34 54L-35 48L-37 54L-37 46L-39 50L-38 40Z"
      pen.body("Hands", hand + mirror(hand), "paper", 1)
      pen.body("Face", "M-10 -54C-10 -64 10 -64 10 -54C10 -44 6 -38 0 -38C-6 -38 -10 -44 -10 -54Z", "paper", 1.2)
      if (v.headband) pen.body("Headband", "M-10 -60L10 -60L0 -70Z", "paper", 1.1)
      const veil = v.hair === "veiled"
      pen.fill(
        "Hair",
        veil
          ? "M-16 -60C-14 -70 14 -70 16 -60C18 -40 18 -20 14 4L10 -12L8 6L4 -20L2 2L-2 -18L-4 6L-8 -14L-10 2L-14 -16Z"
          : "M-16 -60C-14 -70 14 -70 16 -60C18 -40 18 -20 14 4L10 -12L8 -30C6 -44 4 -52 0 -58C-4 -50 -6 -44 -6 -36L-8 -14L-10 2L-14 -16Z",
      )
      const strands = Array.from({ length: 6 }, (_, i) => {
        const x = -12 + i * 5 + pen.random(-1, 1)
        return taper(
          [
            [x, -58],
            [x + pen.random(-1.5, 1.5), -40],
            [x + pen.random(-2, 2), -22],
          ],
          0.8,
          0.1,
          0.1,
        )
      }).join("")
      pen.fill("Hair strands", strands, "paper")
      if (!veil) {
        pen.fill("Eye", "M4 -50Q6 -52 8 -50Q6 -48.4 4 -50Z")
        pen.line("Eye shadow", "M3 -53Q6 -55 9 -52.6", 0.5)
      } else pen.fill("Glint", "M-1 -46L1 -46L0 -44Z", "paper")
      pen.fill(
        "Ghost light",
        taper(
          [
            [-30, 10],
            [-34, 30],
            [-32, 50],
          ],
          1.2,
          0.1,
          0.1,
        ) +
          taper(
            [
              [30, 10],
              [34, 30],
              [32, 50],
            ],
            1.2,
            0.1,
            0.1,
          ),
        "tone",
      )
    },
  ),
  hitodama: creature(
    "A hitodama spirit flame with a bright core and a flickering trailing tail",
    [56, 116],
    { tail: range(0.7, 1, 1.4), lean: range(-1, 0.3, 1), glow: flag(true), seed },
    (pen, v) => {
      const t = Number(v.tail),
        lean = Number(v.lean)
      const sway = (d: string) => moved(d, (x, y) => [x + lean * ((30 - y) / 80) ** 2 * 20, y])
      if (v.glow) {
        pen.fill("Glow", "M-27 26C-27 6 -14 -6 0 -6C14 -6 27 6 27 26C27 44 14 54 0 54C-14 54 -27 44 -27 26Z", "tone")
      }
      const top = 30 - 60 * t
      const flame = `M0 ${top}C4 ${top + 20} 18 ${top + 30} 16 ${top + 50}C18 ${10} 20 20 18 30C18 42 10 48 0 48C-10 48 -18 42 -18 30C-18 18 -10 10 -4 4C-8 ${top + 40} -2 ${top + 20} 0 ${top}Z`
      pen.body("Flame", sway(flame), "shade", 1.6)
      const licks = Array.from({ length: 4 }, (_, i) => {
        const y = 10 - i * 12 * t
        const x = pen.random(-6, 8)
        return taper(
          [
            [x, y],
            [x + pen.random(-2, 4), y - 6 * t],
            [x + pen.random(0, 6), y - 12 * t],
          ],
          2,
          0.6,
          0.1,
        )
      }).join("")
      pen.fill("Licks", sway(licks), "tone")
      pen.body(
        "Core",
        sway(
          `M0 ${top + 40}C2 ${top + 54} 12 18 12 30C12 38 6 42 0 42C-6 42 -12 38 -12 30C-12 20 -4 14 0 ${top + 40}Z`,
        ),
        "paper",
        0.8,
      )
      pen.fill("Shine", sway("M-6 26Q-6 20 -2 18Q-4 24 -4 30Z"), "tone")
    },
  ),
  "kitsune-mask": creature(
    "A white kitsune fox mask with painted marks, slit eyes and a tied cord",
    [98, 110],
    { marks: choice("shrine", "plain", "dark"), cord: flag(true), cracked: flag(false), smile: range(-1, 0.6, 1) },
    (pen, v) => {
      const dark = v.marks === "dark",
        face = dark ? "ink" : "paper",
        line = dark ? "paper" : "ink"
      if (v.cord) {
        pen.line("Cord", "M-30 -6C-40 -4 -44 10 -46 24M30 -6C40 -4 44 10 46 24", 1.4)
        pen.body("Tassels", "M-48 22L-44 22L-43 36L-49 36ZM44 22L48 22L49 36L43 36Z", "tone", 0.8)
      }
      const ear = "M-30 -20L-36 -52Q-34 -56 -30 -52L-12 -34Z"
      pen.body("Ears", ear + mirror(ear), face, 1.6)
      pen.fill(
        "Inner ears",
        "M-29 -26L-33 -46L-18 -34Z" + mirror("M-29 -26L-33 -46L-18 -34Z"),
        dark ? "shade" : "shade",
      )
      pen.body(
        "Mask",
        "M0 -40C18 -40 32 -30 32 -10C32 6 22 20 12 34Q6 50 0 52Q-6 50 -12 34C-22 20 -32 6 -32 -10C-32 -30 -18 -40 0 -40Z",
        face,
        1.8,
      )
      pen.fill(
        "Mask shade",
        "M32 -10C32 6 22 20 12 34Q6 50 0 52Q8 40 14 28C22 14 28 2 30 -14Z",
        dark ? "shade" : "tone",
      )
      if (v.marks !== "plain") {
        const mark =
          "M-8 -34Q-14 -26 -12 -18Q-6 -24 -8 -34ZM-28 4Q-22 2 -14 6Q-22 8 -28 4ZM-26 12Q-20 10 -14 12Q-20 14 -26 12Z"
        pen.fill("Painted marks", mark + mirror(mark), "shade")
        pen.fill("Brow dots", ring(-12, -26, 2.2) + ring(12, -26, 2.2), line)
      }
      const eye = "M-22 -12Q-14 -18 -6 -10Q-14 -10 -22 -12Z"
      pen.fill("Eye slits", eye + mirror(eye), line)
      pen.line("Eye rims", "M-24 -10Q-14 -20 -4 -9" + mirror("M-24 -10Q-14 -20 -4 -9"), 0.6, line)
      pen.fill("Nose", "M-3 42Q0 40 3 42Q2 46 0 47Q-2 46 -3 42Z", line)
      const k = Number(v.smile) * 6
      pen.line("Mouth", `M0 47L0 50M-10 ${36 - k}Q-6 ${42 + k * 0.4} 0 47Q6 ${42 + k * 0.4} 10 ${36 - k}`, 0.9, line)
      pen.fill(
        "Whisker marks",
        taper(
          [
            [-18, 24],
            [-24, 22],
            [-30, 18],
          ],
          1.4,
        ) +
          mirror(
            taper(
              [
                [-18, 24],
                [-24, 22],
                [-30, 18],
              ],
              1.4,
            ),
          ),
        line,
      )
      pen.fill(
        "Lacquer shine",
        taper(
          [
            [-22, -32],
            [-28, -22],
            [-29, -8],
          ],
          1.8,
          0.1,
          0.1,
        ),
        dark ? "tone" : "paper",
      )
      if (v.cracked) pen.line("Crack", "M16 -40L12 -28L18 -22L10 -10L14 -2", 0.8, line)
    },
  ),
  "oni-mask": creature(
    "An oni demon mask with horns, bulging eyes, heavy brows and bared fangs",
    [88, 132],
    { horns: choice("two", "one"), skin: choice("pale", "dark"), fangs: range(0.5, 1, 1.5), rage: flag(true) },
    (pen, v) => {
      const dark = v.skin === "dark",
        skin = dark ? "shade" : "tone",
        f = Number(v.fangs)
      const horn = "M-18 -34C-24 -46 -26 -56 -22 -64C-18 -56 -12 -46 -8 -38Z"
      pen.body(
        "Horns",
        v.horns === "two" ? horn + mirror(horn) : "M-6 -38C-6 -52 -2 -62 0 -66C2 -62 6 -52 6 -38Z",
        "paper",
        1.4,
      )
      pen.line(
        "Horn rings",
        v.horns === "two"
          ? "M-21 -44L-13 -42M-22 -50L-16 -49M21 -44L13 -42M22 -50L16 -49"
          : "M-5 -46L5 -46M-4 -54L4 -54",
        0.6,
      )
      pen.body(
        "Hair",
        "M-40 -20C-44 -40 -30 -46 0 -46C30 -46 44 -40 40 -20L36 -28L32 -18L28 -30L20 -24L0 -32L-20 -24L-28 -30L-32 -18L-36 -28Z",
        "ink",
        1,
      )
      pen.body(
        "Face",
        "M-34 -24C-34 -36 34 -36 34 -24C38 -6 36 18 26 34C18 46 8 52 0 52C-8 52 -18 46 -26 34C-36 18 -38 -6 -34 -24Z",
        skin,
        1.8,
      )
      pen.line("Wrinkles", "M-10 -30Q0 -26 10 -30M-8 -26Q0 -22 8 -26M-28 4Q-24 14 -26 22M28 4Q24 14 26 22", 0.7)
      const brow = v.rage
        ? "M-30 -22Q-18 -24 -4 -12L-6 -8Q-18 -16 -30 -16Z"
        : "M-30 -20Q-18 -26 -4 -20L-4 -16Q-18 -20 -30 -14Z"
      pen.fill("Brows", brow + mirror(brow))
      const eye = ring(-16, -6, 7, 6)
      pen.body("Eyes", eye + mirror(eye), "paper", 1.4)
      pen.fill("Pupils", ring(-15, -6, 2.6) + ring(15, -6, 2.6))
      pen.fill("Gold glint", ring(-14, -7.4, 0.9) + ring(16, -7.4, 0.9), "paper")
      pen.body("Nose", "M-6 0Q0 -2 6 0L10 12Q0 16 -10 12Z", skin, 1.3)
      pen.fill("Nostrils", "M-7 11Q-4 8 -2 11ZM7 11Q4 8 2 11Z")
      pen.fill("Mouth", "M-22 22Q0 18 22 22Q20 40 0 42Q-20 40 -22 22Z")
      pen.fill("Teeth", "M-16 22L16 22L15 26L-15 26Z", "paper")
      const fang = `M-18 23L-14 ${23 + 12 * f}L-10 23Z`
      pen.fill("Fangs", fang + mirror(fang) + `M-14 41L-11 ${41 - 8 * f}L-8 40ZM14 41L11 ${41 - 8 * f}L8 40Z`, "paper")
      pen.fill(
        "Contour weight",
        taper(
          [
            [34, -20],
            [36, 6],
            [28, 32],
            [10, 50],
            [-4, 52],
          ],
          3,
          0.2,
          0.1,
        ),
      )
    },
  ),
  "chochin-obake": creature(
    "A paper lantern ghost with one huge eye, a gaping mouth and a long tongue",
    [76, 120],
    { mood: choice("grin", "glare"), tongue: range(0.3, 1, 1.4), torn: flag(true), lit: flag(false) },
    (pen, v) => {
      const tongue = Number(v.tongue)
      pen.body("Cap", "M-12 -56L12 -56L14 -48L-14 -48Z", "ink", 1)
      pen.line("Handle", "M0 -56L0 -60", 1.6)
      pen.body(
        "Lantern",
        "M-14 -48C-34 -44 -38 -24 -38 -4C-38 18 -32 34 -14 42L14 42C32 34 38 18 38 -4C38 -24 34 -44 14 -48Z",
        v.lit ? "paper" : "tone",
        1.6,
      )
      pen.line(
        "Ribs",
        [-36, -26, -14, -2, 10, 22, 32]
          .map(
            (y) =>
              `M${-Math.sqrt(Math.max(0, 1 - ((y + 4) / 46) ** 2)) * 37} ${y}Q0 ${y + 4} ${Math.sqrt(Math.max(0, 1 - ((y + 4) / 46) ** 2)) * 37} ${y}`,
          )
          .join(""),
        0.6,
      )
      pen.body("Base", "M-14 42L14 42L12 50L-12 50Z", "ink", 1)
      if (v.torn) {
        pen.fill("Tear", "M18 -30L26 -20L22 -14L30 -6L22 -2Z", "paper")
        pen.line("Torn edge", "M18 -30L26 -20L22 -14L30 -6L22 -2", 0.7)
      }
      const glare = v.mood === "glare"
      pen.body("Eye", glare ? "M-24 -24Q-8 -30 8 -18Q-8 -8 -24 -14Z" : ring(-8, -18, 13, 11), "paper", 1.6)
      pen.fill("Iris", ring(-6, -18, glare ? 4 : 6))
      pen.fill("Glint", ring(-4, -21, 1.8), "paper")
      if (glare)
        pen.fill(
          "Brow",
          taper(
            [
              [-26, -30],
              [-10, -32],
              [10, -24],
            ],
            2.6,
          ),
        )
      pen.fill("Mouth", "M-26 8Q0 2 26 6Q22 28 0 30Q-22 28 -26 8Z")
      pen.body(
        "Tongue",
        `M-8 16Q0 12 8 16C10 ${28 + 20 * tongue} 4 ${34 + 16 * tongue} -4 ${36 + 16 * tongue}C-6 ${30 + 14 * tongue} -10 ${24 + 10 * tongue} -8 16Z`,
        "tone",
        1.3,
      )
      pen.line("Tongue seam", `M0 18Q2 ${26 + 12 * tongue} -1 ${32 + 14 * tongue}`, 0.6)
      pen.fill("Teeth", "M-22 8L-18 8L-20 12ZM18 7L22 7L20 11Z", "paper")
    },
  ),
}
