import {
  bend,
  cloth,
  direction,
  edge,
  fit,
  hatch,
  ink,
  length,
  light,
  material,
  pen,
  repeat,
  screen,
  tension,
} from "./ink.js"

function detail(
  about: string,
  w: number,
  h: number,
  d: string,
  shade: string,
  creases: string,
  high: string,
  stitch: string,
  grain: string,
) {
  return cloth(about, [w, h], { material, length, direction, tension }, (p) => {
    const art = [edge("Folded cloth", d, 2)]
    if (p.material !== "cotton") art.push(screen(d, p.material === "leather"))
    art.push(
      screen(shade, p.material !== "silk"),
      ink("Turned edge", creases),
      pen("Stitches", stitch, p.material === "denim" ? 1.2 : 0.7),
    )
    if (p.material === "denim") art.push(ink("Twill", grain))
    if (p.material === "cotton") art.push(screen(grain))
    if (p.material !== "cotton") art.push(light(high))
    return fit(art, (x, y) => {
      const t = y / h
      return [
        x * (1 + (0.5 - Number(p.tension)) * 0.65 * Math.abs(t)) + Number(p.direction) * w * 0.32 * t * t,
        y * Number(p.length),
      ]
    })
  })
}

export const edges = {
  "ribbon-knot": detail(
    "Pinched ribbon centred on the knot, with short ends for attaching loops",
    86,
    54,
    "M-39 -21Q-22 -20 -13 -14Q-8 -29 12 -24Q18 -22 19 -13L42 -21L39 18Q24 17 15 13Q14 26 -4 25Q-14 25 -17 16L-40 23Q-35 0 -39 -21Z",
    "M-38 -19L-12 -9L-17 15L-34 20L-22 4ZM14 13Q22 -4 18 -13L39 -19L26 -1L39 17ZM-16 14Q7 24 15 6L12 20L-8 25Z",
    "M-13 -15Q-22 5 -15 19Q-15 9 -9 -14Q-2 -22 9 -23Q-8 -27 -13 -15ZM13 -22Q23 -5 4 23Q16 22 16 12L20 14Q19 8 28 8L19 5Q25 0 37 -2L20 -3Q19 -19 13 -22ZM-39 -12L-19 -3L-17 8L-32 13L-22 5ZM-39 24L-17 15L-9 23L-17 19ZM-3 -11Q-11 6 -5 15L-5 3ZM4 7L12 -16Q6 -5 4 7ZM22 -7L42 -20L30 -10Z",
    "M-12 -4Q-6 -22 9 -20L-3 -14L1 -15ZM-12 1L-9 -5L-10 7ZM-3 17Q9 12 15 -7L10 12ZM23 1L38 -8L36 -4ZM-33 -17L-21 -11L-31 -13Z",
    "M-12 17Q-4 24 6 19M-9 -15L-5 -18",
    hatch(-34, -12, 6, 4, 7) + hatch(20, 9, 7, 4, 6),
  ),
  "collar-edge": detail(
    "Pointed shirt collar leaf from the neck seam down to the right",
    80,
    85,
    "M0 0Q30 4 51 13L78 82L21 55Q4 34 0 0Z",
    "M0 0Q26 11 51 13L74 74L45 22ZM21 55L3 19Q21 48 50 64L76 80Z",
    "M0 0Q18 9 48 15L65 48L52 12Q30 4 0 0ZM4 24Q9 42 21 56L79 83L42 63L24 54ZM22 13Q37 20 58 50L44 29ZM14 27L24 47L20 35ZM76 80L67 56L69 71Z",
    "M10 15L38 28L29 20ZM47 18L65 61L59 39ZM24 49L54 66L35 54Z",
    "M6 17Q11 37 24 52L70 74L50 20M25 50L30 52M34 54L41 58M44 59L51 62M55 64L62 67",
    hatch(27, 54, 8, 7, 9) + hatch(37, 16, 5, 7, 8),
  ),
  cuff: detail(
    "Turned cuff extending up from the centre of the wrist opening",
    94,
    58,
    "M-46 -53Q-3 -43 43 -56Q46 -23 39 -6Q4 6 -41 -5Z",
    "M-45 -51L-30 -46Q-33 -20 -24 -2L-41 -5ZM21 -50L42 -55Q46 -28 39 -6L20 -2Q25 -24 21 -50ZM-37 -7Q6 1 41 -13L39 -6Q8 5 -37 -5Z",
    "M-46 -54Q-4 -42 44 -57L40 -51Q15 -45 -2 -47ZM-45 -49L-42 -4Q2 7 39 -5Q-3 2 -38 -7ZM43 -54Q47 -26 39 -6L32 -5L38 -10ZM24 -50Q31 -27 23 -4L29 -16ZM-31 -49L-26 -12Q-33 -24 -31 -49ZM-41 -41L-36 -15L-36 -30ZM12 -25L24 -27L18 -24ZM-27 -43Q-26 -31 -20 -25L-25 -38ZM-34 -29L-31 -12L-34 -18ZM32 -40L37 -48L31 -37ZM13 -24L19 -22L23 -24Z",
    "M-27 -44Q-22 -21 -19 -13L-18 -31ZM26 -47L38 -51L31 -44ZM29 -40L35 -47L32 -30ZM-15 -5L12 -6L3 -4Z",
    "M-39 -43Q2 -37 38 -48M-36 -10Q0 -2 35 -11M-17 -43Q-16 -24 -13 -7M-14 -42L-11 -7" +
      repeat(9, (i) => bend("M0 0L4 0", (x, y) => [x + i * 8 - 36, y - 12 - (i - 4) ** 2 * 0.22])),
    hatch(-39, -21, 5, 3, 10) + hatch(30, -17, 5, 3, -14),
  ),
  "pleat-edge": detail(
    "Knife pleat falling from the waist seam with a folded return at the hem",
    54,
    100,
    "M0 0L21 0Q27 51 31 96Q15 103 -16 97Q-9 67 0 0Z",
    "M0 0L10 0Q7 70 19 99Q4 102 -16 97Q-5 59 0 0Z",
    "M0 0Q-10 76 -17 98Q0 102 19 99Q8 95 -12 95ZM10 0Q6 53 11 82L4 55ZM5 24Q0 77 -8 96L5 83L1 91ZM20 11L31 95L25 64ZM12 78L19 99L22 98ZM-5 73L-8 85L-5 80Z",
    "M4 9L-8 91L-3 79ZM11 16Q10 62 20 93L17 52ZM-11 96L6 98L-4 98Z",
    "M-11 91Q5 95 29 91M-9 89L-6 90M-4 90L2 91M6 91L10 91M14 91L18 91M21 90L26 90",
    hatch(-6, 89, 8, 1, -12),
  ),
}
