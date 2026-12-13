import grid from "./grid.json" with { type: "json" }
import type { ShapeDef } from "../shapes/index.js"

const ink: Record<string, string> = {
  sweat:
    "M57 1C55 26 83 53 78 76C73 105 26 106 23 76C20 53 45 30 57 1ZM54 23C44 47 28 61 33 78C38 95 67 92 69 73C71 59 59 44 54 23ZM60 55Q73 79 51 83Q62 75 60 55Z",
  vein: "M37 2L49 4Q45 45 3 48L1 35Q34 36 37 2ZM55 7L66 4Q68 32 96 36L94 48Q57 40 55 7ZM3 53Q41 54 47 96L34 98Q35 66 6 65ZM53 92Q57 53 99 54L97 66Q67 63 64 96Z",
  blush:
    "M1 59Q5 41 24 29Q20 45 1 59ZM14 71Q19 45 45 22Q36 53 14 71ZM31 78Q39 46 66 19Q57 53 31 78ZM52 77Q59 48 85 24Q76 54 52 77ZM75 68Q80 48 99 35Q95 55 75 68Z",
  heart:
    "M48 94C40 81 0 53 4 28C7 5 36 1 47 30C67 -3 101 9 95 37C91 56 67 70 48 94ZM57 37Q68 24 80 26C71 17 61 25 57 37Z",
  note: "M50 4Q89 16 80 44Q76 56 65 60Q80 39 58 28L55 75C54 98 10 105 13 82Q15 63 43 65Z",
  steam:
    "M6 92C40 65 -7 58 22 25Q15 43 30 56Q46 76 6 92ZM38 99C78 55 11 47 62 0C41 38 96 47 38 99ZM71 88C99 60 59 52 91 24C77 48 117 63 71 88Z",
  zzz: "M2 66L42 61L21 86L43 82L41 92L2 97L22 72L4 76ZM29 37L65 31L48 54L68 50L66 59L29 64L46 42L31 46ZM61 9L95 3L79 24L96 19L95 27L62 32L77 12L63 16Z",
  exclaim: "M9 24L26 17L34 88Q21 63 9 24ZM56 1L75 7Q61 54 42 85ZM89 41L99 55L49 94Q65 65 89 41Z",
  question:
    "M15 29C16 -7 83 -8 85 23C88 54 49 47 48 70L38 68C34 47 68 43 64 25C62 12 38 11 36 33ZM49 87C48 103 26 100 30 85C33 72 51 74 49 87Z",
  tears:
    "M2 62Q14 30 56 29C33 40 29 75 8 71Q2 70 2 62ZM11 62Q18 65 30 43Q16 51 11 62ZM44 66Q52 53 60 42Q64 70 56 83C49 96 31 86 44 66ZM49 81Q54 77 54 64Q45 76 49 81ZM68 29Q83 16 98 17Q76 46 68 29Z",
  sparkle:
    "M47 0C52 35 55 43 91 48C57 52 51 61 46 100C41 61 37 55 4 50C37 44 41 38 47 0ZM82 4Q83 17 96 19Q83 21 81 34Q79 21 69 20Q80 18 82 4Z",
  spiral:
    "M95 58C101 2 17 -4 15 52C14 93 77 97 78 52C78 23 37 23 36 51C35 65 59 67 58 49Q54 55 49 52C41 42 67 35 68 52C68 80 24 77 25 51C26 10 90 15 89 53C88 109 1 111 3 51C5 -18 116 -10 95 58Z",
}

const moved = (d: string) =>
  d.replace(
    /(-?\d{1,3}) (-?\d{1,3})/g,
    (_, a: string, b: string) => String(Number(a) - grid.centre) + " " + String(Number(b) - grid.centre),
  )

const about: Record<string, string> = {
  sweat: "A sweat drop with a highlight, for nerves or embarrassment",
  vein: "A cross-popping vein, the anger mark on a forehead or temple",
  blush: "Diagonal blush strokes across a cheek",
  heart: "A heart with a highlight, for love or delight",
  note: "A music note, for humming or a cheerful mood",
  steam: "Three rising steam puffs, for anger or heat",
  zzz: "Three Zs drifting up, for sleep",
  exclaim: "Three surprise strokes bursting from a head",
  question: "A question mark, for confusion",
  tears: "Streaming tears with highlights, for crying",
  sparkle: "A four-point sparkle with a small twin, for shine or charm",
  spiral: "A dizzy spiral, for confusion or a daze",
}

const mark = (kind: string, art: string, span: number): ShapeDef => {
  const d = moved(art)
  const edge = kind === "sweat" || kind === "heart" ? d.slice(0, d.indexOf("Z") + 1) : d
  return {
    about: about[kind]!,
    category: "marks",
    box: [span, span],
    params: {},
    draw: () => [
      { name: kind + " edge", d: edge, fill: "paper", stroke: "paper", width: span * grid.border },
      { name: kind, d, fill: "ink" },
    ],
  }
}

export const shapes: Readonly<Record<string, ShapeDef>> = Object.fromEntries(
  Object.entries(ink).map(([kind, art]) => [kind, mark(kind, art, grid.span)]),
)
