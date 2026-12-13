import { cloth, direction, fit, hatch, ink, length, light, material, screen, seed, tension } from "./ink.js"

function fold(about: string, w: number, h: number, shadow: string, creases: string, glints: string, weave: string) {
  return cloth(about, [w, h], { tension, length, direction, material, seed }, (p) => {
    const pull = Number(p.tension) - 0.5
    const phase = Number(p.seed) * 2.4
    const stiff = p.material === "leather" || p.material === "denim"
    const sheen = p.material === "leather" || p.material === "silk"
    const lines = [screen(shadow, stiff), ink("Creases", creases)]
    if (!sheen) lines.push({ ...ink("Hatching", weave), fill: stiff ? "ink" : "shade" })
    if (sheen) lines.push(light(glints))
    const slack = (1 - Number(p.tension) * 0.7) * (stiff ? 0.65 : 1)
    const flare = Math.sin(Number(p.seed) * 1.75) * slack * 0.32
    const depth = Math.sin(Number(p.seed) * 4.32) * slack * 0.17
    return fit(lines, (x, y) => {
      const t = y / h
      const ripple = Math.sin(t * 6 + phase) - Math.sin(phase)
      const sweep = Number(p.direction) * 0.32 * t + slack * ripple * 0.065
      return [
        x * (1 - pull * 0.32 + flare * t) + w * sweep,
        Number(p.length) *
          (y * (1 + pull * 0.28 + depth * Math.sin((4 * x) / w + phase)) +
            slack * 4 * Math.sin(phase + (x / w) * 5) * t),
      ]
    })
  })
}

export const folds = {
  "fold-pipe": fold(
    "Tubular folds hanging from the middle of a gathered seam",
    76,
    100,
    "M-10 1Q-14 59 -33 88Q-22 82 -19 95Q-12 70 -10 1ZM5 4Q11 62 3 88Q12 84 17 98Q20 79 5 4ZM18 13Q30 74 29 88L38 89Z",
    "M-10 0Q-15 67 -33 87Q-25 82 -21 87Q-26 79 -20 70Q-11 46 -10 0ZM-18 94Q-9 67 -10 26Q-11 87 -18 94ZM-19 96Q-9 102 2 87Q-9 106 -19 96ZM1 91Q10 79 8 39Q13 84 1 91ZM5 5Q19 68 16 97Q17 104 24 99Q19 100 19 91Q19 68 5 5ZM21 32Q31 72 29 89Q34 82 40 92Q37 83 32 85ZM-20 18L-29 60Q-21 39 -20 18ZM-2 4Q2 13 0 35Z",
    "M-15 51L-20 77L-17 69ZM11 59L10 86L13 79ZM32 79L35 86L33 84Z",
    hatch(-28, 83, 5, 6, -10) + hatch(8, 87, 4, 1, -14),
  ),
  "fold-zigzag": fold(
    "Alternating compression folds down from a trouser seam",
    70,
    100,
    "M-31 9Q-3 26 19 32L-22 47Q-7 35 3 30ZM-22 47Q9 50 31 64L-18 86Q7 70 12 64ZM-18 86Q7 97 22 100L-9 83Z",
    "M-31 9Q-18 19 10 29Q25 33 11 36Q-4 39 -23 47Q-9 38 8 32Q-19 19 -31 9ZM-21 48Q8 50 32 64Q19 59 4 58L13 58ZM31 64Q18 76 -18 86Q8 77 15 67ZM-19 86L-9 84Q-5 92 22 100Q-8 94 -19 86ZM-26 13L-34 29Q-33 20 -26 13ZM-24 44L-26 54L-14 67L-23 53ZM28 43Q27 56 33 61L29 50ZM0 0L13 21L7 14ZM-3 73L-17 64L-11 70ZM-24 36Q-26 42 -17 48Q-31 43 -24 36ZM17 31Q27 29 21 18L27 24L23 34ZM6 69L-8 75L-1 74ZM-12 93Q-2 99 8 99L-3 97ZM-29 14Q-35 21 -30 36L-30 22Z",
    "M-9 25L7 31L-1 30ZM-2 59L21 64L11 65ZM-8 82L13 70L3 77Z",
    hatch(-15, 43, 6, 9, -8) + hatch(5, 61, 5, 7, -3),
  ),
  "fold-spiral": fold(
    "Twisted sleeve folds winding down from the upper seam",
    72,
    100,
    "M-32 35Q4 36 34 0Q32 25 -23 42ZM-31 65C-11 65 31 45 35 26Q36 52 -23 75ZM-25 91Q13 81 29 62Q26 82 -10 99Z",
    "M-33 34Q4 36 34 0Q20 24 -16 34L-28 36L-19 51Q-28 44 -33 34ZM-32 32Q-38 24 -27 7L-30 19ZM33 12Q30 17 34 24L30 20ZM-27 42Q4 35 18 25Q5 36 -27 42ZM-34 61Q-30 69 4 54Q-17 65 -27 65L-23 75Q-34 69 -34 61ZM5 54Q32 40 35 26Q34 47 5 54ZM-24 75Q25 54 30 46Q23 58 -24 75ZM-26 91Q10 81 29 62Q20 80 -20 91L-10 99Q-23 96 -26 91ZM-19 18Q-5 20 13 8Q-2 21 -19 18ZM-4 87L15 79L9 83ZM-24 77L-26 87L-27 81ZM23 59L12 70L18 67Z",
    "M-24 37Q-6 35 7 29L-18 39ZM-22 68L5 56L-7 64ZM-1 88L16 79L10 84Z",
    hatch(-24, 40, 6, 6, -6) + hatch(-17, 70, 6, 5, -9),
  ),
  "fold-half-lock": fold(
    "A fold doubled back on itself below the inside of a bend",
    80,
    77,
    "M-34 11Q2 28 30 19Q44 21 19 37L-14 52L20 27ZM-15 52Q-15 61 25 77Q11 62 9 48Z",
    "M-37 9Q1 27 32 19Q47 19 20 37Q36 22 29 23Q0 29 -37 9ZM17 28Q-17 44 -16 54Q-20 46 -6 39ZM-15 51Q-10 61 26 77Q-3 60 8 48L-7 51L18 37ZM-26 18Q-12 26 2 26L-14 25ZM-2 0Q13 13 28 15Q17 16 -2 0ZM-32 34L-23 53L-23 47ZM33 34Q24 47 16 46Z",
    "M0 24L23 22L15 25ZM-9 50L21 29L10 40ZM-6 55L11 67L2 56Z",
    hatch(0, 29, 7, 7, -5) + hatch(-4, 56, 5, 6, 8),
  ),
  "fold-diaper": fold(
    "Scalloped drape suspended from two pins, anchored midway between them",
    100,
    65,
    "M-49 0Q-5 65 50 0Q6 83 -49 0ZM-37 28Q0 78 44 15Q10 91 -37 28ZM-32 43Q-7 71 25 50Q-2 82 -32 43Z",
    "M-50 0Q-1 65 50 0Q1 70 -50 0ZM-47 7Q-34 32 -6 40Q-34 35 -47 7ZM-40 23Q4 82 44 15Q8 86 -40 23ZM-34 41Q-5 72 25 50Q4 72 -19 55ZM-19 56Q5 74 29 51Q7 78 -19 56ZM50 0L38 35Q47 22 50 0ZM-49 3L-39 30L-39 22ZM-44 0Q-18 23 2 19Q-19 26 -44 0Z",
    "M-19 30Q3 40 24 27Q3 44 -19 30ZM-12 49L12 51L3 54Z",
    hatch(-8, 40, 8, 6, -6) + hatch(-5, 56, 6, 6, -5),
  ),
  "fold-drop": fold(
    "A long cascade falling from one pin at the top",
    73,
    100,
    "M0 0C0 37 -34 54 -25 68Q-11 77 -4 93Q-12 69 -3 46ZM1 2Q4 53 26 79L35 83ZM-20 65L-34 86Q-22 77 -14 85Z",
    "M0 0C-2 37 -34 54 -25 68Q-25 58 -10 41Q1 26 0 0ZM-27 64Q-24 71 -3 93Q-15 72 -13 62L-19 68ZM-22 70L-34 86Q-23 75 -14 85Q-22 75 -26 79ZM-3 40Q-12 77 -2 86Q-8 71 -3 40ZM1 2Q3 53 26 79Q8 51 1 2ZM5 13L35 83L23 72L30 76ZM5 51Q4 79 -4 94Q3 104 17 96Q4 101 0 93Q7 81 5 51ZM-5 6L-21 33L-11 21Z",
    "M-14 49Q-22 64 -20 67L-19 59ZM12 38L26 73L18 59Z",
    hatch(-22, 64, 6, 4, -10) + hatch(22, 74, 4, -4, -11),
  ),
  "fold-inert": fold(
    "Cloth pooled on a surface, anchored where the hanging edge meets it",
    104,
    47,
    "M-49 30Q-13 23 0 0Q-6 21 -19 26L3 24L-14 35ZM-8 36Q9 20 17 16Q16 24 51 29Q33 41 12 33L6 43Z",
    "M0 0Q-13 24 -49 30L-32 31Q-16 27 -3 12ZM-51 31L-19 33L-4 23Q-20 30 -26 29ZM-10 36Q7 20 17 16Q9 21 3 32L17 29ZM15 16Q18 23 50 29L30 27Q18 26 15 16ZM52 29Q34 42 13 33L29 35ZM-35 35Q-14 37 6 46L22 40L7 43Q-18 34 -35 35ZM7 5L-3 19L5 12ZM-17 11L-38 22L-26 18Z",
    "M-31 28L-10 19L-19 25ZM10 26L28 28L17 25Z",
    hatch(-26, 32, 5, 7, -7) + hatch(28, 35, 7, 5, -5),
  ),
  "fold-elbow": fold(
    "Sleeve compression spreading right from the inner elbow",
    85,
    80,
    "M0 0L62 -32Q32 -9 27 -2L76 6Q29 9 0 0ZM7 6Q47 11 64 35Q27 20 7 6Z",
    "M0 0Q14 -5 62 -32Q33 -12 18 -6L10 -1L49 5L26 4ZM21 -4Q51 -1 78 7L42 2ZM4 4Q51 13 64 35Q46 18 22 13ZM0 6Q14 23 34 33L18 27ZM4 -5L20 -34Q19 -24 4 -5ZM33 -4L53 -14L45 -9ZM83 3L73 20L74 14ZM9 15L17 37L10 24Z",
    "M11 -3L43 -21L25 -9ZM17 2L45 5L28 5ZM28 15L51 25L43 19Z",
    hatch(22, 0, 7, 7, -7) + hatch(33, 20, 6, 6, 5),
  ),
  "fold-knee": fold(
    "Trouser creases wrapping left from the side seam at the knee",
    80,
    93,
    "M0 0Q-42 -26 -74 -14Q-45 -14 -20 0L-65 22Q-42 23 0 0ZM-4 9L-47 41Q-37 26 -4 9Z",
    "M0 0Q-42 -27 -75 -14Q-48 -19 -25 -7L-37 -9ZM-16 -2L-65 22Q-49 20 -31 10L-38 11ZM-2 2Q-10 12 -41 18L-16 11ZM-4 9Q-38 28 -47 41Q-34 30 -4 9ZM-7 -7L-39 -47Q-24 -21 -7 -7ZM-70 -8Q-45 -13 -24 -1Q-43 -15 -70 -8ZM-64 25L-73 39L-70 29ZM-30 34L-17 20L-22 28Z",
    "M-47 -14L-13 -3L-27 -10ZM-48 18L-16 2L-32 12Z",
    hatch(-35, -8, 7, 7, 5) + hatch(-49, 18, 5, 9, -8),
  ),
  "fold-tension": fold(
    "Long tension lines fanning down from a tug or fastening",
    90,
    100,
    "M0 0Q-6 38 -43 83Q-10 52 0 0ZM2 1Q7 43 0 98L11 46ZM7 10Q17 50 46 65Z",
    "M0 0Q-1 43 -43 83Q-13 48 0 0ZM-2 2Q-19 29 -38 38L-18 25ZM1 0Q11 43 0 100Q6 88 8 48ZM5 6Q24 55 46 65Q25 50 5 6ZM13 30L26 87Q26 62 13 30ZM-9 45L-21 85L-18 68ZM-13 14L-25 22L-19 20Z",
    "M-10 41L-28 65L-17 48ZM6 21L7 58L9 44ZM19 37L34 55L26 43Z",
    hatch(-7, 20, 4, -3, 10) + hatch(5, 44, 4, 1, 14),
  ),
  "fold-gather": fold(
    "Small gathers opening down from the centre of a stitched seam",
    96,
    62,
    "M-37 1L-48 46L-27 2ZM-23 3L-17 34L-13 4ZM-6 3Q2 18 -10 62Q6 34 3 4ZM15 3L30 54L24 2ZM31 1L48 28L39 0Z",
    "M-46 0Q-3 6 46 0Q17 6 -19 4ZM-36 1L-47 46L-31 2ZM-25 2Q-16 10 -17 34L-19 9L-13 4ZM-7 3Q3 15 -10 62Q3 34 -2 4ZM4 4Q2 24 8 30L7 18ZM15 3L30 54L20 10L24 2ZM29 1L48 28L36 6L39 0ZM-31 16L-42 57L-32 29ZM-13 17L-11 43L-10 30ZM28 13L37 37L34 23Z",
    "M-37 7L-41 29L-34 9ZM-2 13L-3 38L0 24ZM19 7L26 32L22 10Z",
    hatch(-38, 6, 4, -3, 10) + hatch(16, 6, 4, 5, 10),
  ),
  "fold-bunch": fold(
    "Crushed sleeve folds stacking above the centre of a cuff",
    90,
    82,
    "M-43 -63Q-20 -43 35 -58L-15 -37ZM-37 -32Q11 -30 40 -47L26 -24L3 -21ZM-33 -14L9 -13L36 -19Q18 -7 5 -7L-21 -2Z",
    "M-44 -64Q-15 -44 36 -59Q-17 -38 -44 -64ZM36 -58L-17 -36L5 -48L-3 -42ZM-40 -34Q-9 -27 40 -47Q5 -28 -25 -31L-2 -21ZM42 -48L29 -21L14 -22L25 -25ZM-35 -15Q12 -9 37 -20Q11 -6 -35 -15ZM-36 -15L-20 -2L-25 -11ZM-10 -6L0 0L28 -12L6 -6L-2 -2ZM-42 -57L-28 -35L-38 -43ZM-22 -82L4 -63L-16 -72ZM26 -80L12 -63L22 -70ZM-16 -27L17 -25L4 -28ZM-34 -30Q-42 -24 -34 -16L-37 -25ZM-16 -53L12 -55L-5 -56ZM20 -54Q33 -60 34 -68L34 -63ZM-32 -31L-22 -22L-29 -24ZM34 -38L23 -32L28 -33ZM19 -11L13 -6L20 -8Z",
    "M-29 -51L-8 -43L6 -49ZM11 -33L34 -42L26 -35ZM-22 -12L8 -10L-11 -8Z",
    hatch(-19, -48, 7, 7, 7) + hatch(11, -29, 8, 9, -9),
  ),
}
