import { bend, cloth, direction, fit, hatch, ink, length, light, range, repeat, screen, seed, tension } from "./ink.js"

const weave = { density: range(4, 10, 7), direction, tension, seed }
const twill = cloth("Denim twill fading out from the centre of a worn patch", [100, 72], weave, (p) => {
  const n = Math.round(Number(p.density))
  const art = [
    screen(
      "M-47 4L-15 -32L-16 -26L15 -35L9 -29L36 -30L25 -19L45 -23L38 -12L51 -16L18 24L-8 33L-3 27L-27 34L-17 24L-41 27L-29 13L-49 21L-34 1Z",
      true,
    ),
  ]
  for (let j = 0; j < n; j++) {
    const y = ((j - (n - 1) * 0.5) * 54) / n
    const row = (d: string) =>
      repeat(n + 1, (i) =>
        bend(d, (x, v) => {
          const phase = Number(p.seed) * 2.4 + i * 5 + j * 7
          const u = ((i - n * 0.5) * 78) / n + (j % 2) * 3 - y * 0.31
          const strand = (7 + Math.sin(phase) * 2.5) / n
          return [u + x * strand, y + v * strand + Math.sin(phase) * 1.25]
        }),
      )
    art.push(ink("Diagonal rib", row("M-6 6Q-4 1 6 -5L1 1L4 -1Z")))
    art.push(light(row("M-3 5L5 -2L1 3Z")))
  }
  return fit(art, (x, y) => [x + y * Number(p.direction) * 0.38, y * (0.7 + Number(p.tension) * 0.6)])
})

const knit = cloth("Stockinette loops around the centre of a knit patch", [100, 80], weave, (p) => {
  const n = Math.round(Number(p.density))
  const art = []
  for (let j = 0; j < 5; j++) {
    const row = (d: string) =>
      repeat(n, (i) =>
        bend(d, (x, y) => {
          const u = ((i - (n - 1) * 0.5) * 96) / n + (x * 8) / n
          const phase = Number(p.seed) * 2.4 + i * 4
          return [u + (Math.sin(j * 1.8 + phase) * 9) / n, (j - 2) * 14 + y + Math.sin(phase) * 2.3]
        }),
      )
    art.push(screen(row("M-6 -11Q-2 -6 0 1Q2 -6 6 -11L6 -3Q1 4 0 12Q-1 4 -6 -3Z")))
    art.push(
      ink("Knit loops", row("M-6 -10C-5 -3 1 -2 0 11Q-1 6 -4 3Q-7 0 -6 -10ZM0 11C-2 -3 5 -3 6 -10Q7 0 4 3Q1 6 0 11Z")),
    )
    art.push(light(row("M-5 -5Q-2 -2 -1 5L-4 0ZM1 4Q1 -1 5 -5L3 1Z")))
  }
  return fit(art, (x, y) => [x + y * 0.38 * Number(p.direction), y * (0.75 + Number(p.tension) * 0.5)])
})

const sheen = cloth(
  "Silk sheen across a ridge, centred on the bright band",
  [100, 78],
  { length, direction, tension, seed },
  (p) =>
    fit(
      [
        screen(
          "M-50 15C-26 10 -39 -22 -20 -32Q-26 -9 -10 -17Q-1 -21 3 -30Q-4 -1 17 -38Q11 -4 33 -22L48 -28Q27 -8 46 11Q24 -5 22 17Q15 29 6 34L7 23Q-2 27 -6 37Q-4 7 -24 23L-39 34Q-25 10 -50 15Z",
          true,
        ),
        ink(
          "Satin",
          "M-44 15Q-21 6 -26 -23Q-12 -6 -24 15L-24 9ZM-13 3Q2 -5 9 -29Q5 -3 0 7L-2 0L-11 21ZM16 -31Q11 -10 34 -20Q17 -2 23 16Q14 34 6 34Q23 15 12 1ZM31 -4Q42 -6 46 11L31 6Z",
        ),
        light(
          "M-47 5Q-28 1 -22 -11L-23 -4Q-18 -10 -12 -6Q-18 0 -5 -3L-5 6Q-18 2 -25 9L-21 3L-38 11ZM-3 -3L-1 -8L1 2ZM6 -6L10 -12Q7 2 20 -6L17 -2Q29 -13 39 -5Q24 -5 16 10L17 4Q12 7 4 10ZM6 22Q11 13 12 7L11 16ZM-24 23L-15 10L-17 16ZM-14 10L-7 7L-11 11ZM-30 -3Q-22 -7 -21 -21L-20 -14ZM7 -22L7 -8L3 -3ZM17 -1Q27 -14 36 -12Q26 -16 17 -1ZM-2 22Q-2 15 1 10L2 14Z",
        ),
      ],
      (x, y) => [
        x + y * (0.42 * Number(p.direction) + 0.24 * Math.sin(Number(p.seed) * 1.75)),
        y * Number(p.length) * (0.65 + Number(p.tension) * 0.7) + 4 * Math.sin(x * 0.17 + Number(p.seed) * 2.4),
      ],
    ),
)

const leather = cloth(
  "Leather grain and cracks around the centre of a flex crease",
  [100, 70],
  { length, direction, tension, seed },
  (p) =>
    fit(
      [
        screen(
          "M-48 9Q-24 -4 -33 -24Q-19 -14 -23 -32Q-5 -19 28 -35L15 -16Q39 -23 45 -17Q32 -12 33 -3L51 3Q21 3 35 31Q13 14 -7 19Q-22 23 -25 36Q-25 23 -40 25L-28 15Z",
          true,
        ),
        ink(
          "Rolled leather",
          "M-50 12C-30 4 -21 -10 -23 -32Q-15 -23 2 -22L-5 -14L17 -21Q6 -9 -12 -5ZM-19 6Q10 -9 39 -22Q24 -9 41 -4Q16 -7 9 2L3 -1ZM-35 19Q-1 -1 19 9Q25 21 34 26Q18 22 10 15L-7 19L4 8Q-17 14 -27 28L-15 15ZM-13 -28Q-6 -26 12 -32L-2 -27ZM23 5L48 2L30 8ZM-32 3L-30 -17L-27 -8ZM-3 -16L3 -23L16 -24ZM-31 11Q-12 -1 4 -2L-7 3ZM17 2Q28 -3 36 3L25 1Z" +
            hatch(-26, 16, 8, 5, -7) +
            hatch(21, -10, 6, 5, -9),
        ),
        light(
          "M-44 2Q-34 2 -25 -6L-28 -1L-17 -8Q-23 0 -34 5ZM-19 -11L-13 -17L-11 -15L-16 -10ZM-12 -8L-2 -15L-5 -11ZM4 -7L21 -14L16 -10L30 -15L19 -6L21 -9L6 -3ZM-11 12Q5 2 14 5L10 8L15 11L4 8ZM-20 8Q2 -5 32 -5Q5 -6 -20 8ZM12 18L21 20L20 17ZM-10 20L-19 24L-14 20Z" +
            hatch(6, -19, 5, 5, -8) +
            hatch(-23, 12, 6, 5, -5),
        ),
        ink(
          "Grain",
          "M-13 12Q-11 8 -7 10L-9 12ZM-20 31L-14 27L-15 31ZM-32 -5Q-35 -2 -38 -3L-37 -6ZM32 -28L35 -31L37 -29ZM26 -22Q21 -20 23 -24ZM33 5L37 4L32 7ZM-36 -5L-32 -9L-33 -6ZM-26 -7L-22 -14L-22 -9ZM-7 -24L-5 -29L-5 -25ZM32 12L39 10L35 13ZM-36 20L-35 25L-38 23ZM-6 23L2 22L-3 25Z" +
            repeat(21, (i) =>
              bend("M0 0L1 -1L2 0L1 1Z", (x, y) => [
                x + Math.sin(i * 17 + Number(p.seed)) * 26,
                y + Math.cos(i * 17 + Number(p.seed)) * 20,
              ]),
            ),
        ),
      ],
      (x, y) => [
        x * Number(p.length) + y * 0.27 * Math.sin(Number(p.seed) * 1.75),
        y * (1.4 - 0.8 * Number(p.tension)) +
          x * 0.45 * Number(p.direction) +
          Math.sin(x * 0.17 + Number(p.seed) * 2.4) * 3.7,
      ],
    ),
)
export const textures = { "denim-twill": twill, knit, "silk-sheen": sheen, "leather-crease": leather }
