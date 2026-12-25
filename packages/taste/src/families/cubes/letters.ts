const figures = [
  ".###.|#...#|#..##|#.#.#|##..#|#...#|.###.",
  ".#.|##.|.#.|.#.|.#.|.#.|###",
  ".###.|#...#|....#|...#.|..#..|.#...|#####",
  "####.|....#|....#|.###.|....#|....#|####.",
  "...#.|..##.|.#.#.|#..#.|#####|...#.|...#.",
  "#####|#....|####.|....#|....#|#...#|.###.",
  ".###.|#....|#....|####.|#...#|#...#|.###.",
  "#####|....#|...#.|..#..|..#..|.#...|.#...",
  ".###.|#...#|#...#|.###.|#...#|#...#|.###.",
  ".###.|#...#|#...#|.####|....#|....#|.###.",
]

const rowsOf: Readonly<Record<string, string>> = {
  ...Object.fromEntries(figures.map((rows, at) => [at, rows])),
  A: ".###.|#...#|#...#|#####|#...#|#...#|#...#",
  B: "####.|#...#|#...#|####.|#...#|#...#|####.",
  C: ".####|#....|#....|#....|#....|#....|.####",
  D: "####.|#...#|#...#|#...#|#...#|#...#|####.",
  E: "#####|#....|#....|####.|#....|#....|#####",
  F: "#####|#....|#....|####.|#....|#....|#....",
  G: ".####|#....|#....|#.###|#...#|#...#|.####",
  H: "#...#|#...#|#...#|#####|#...#|#...#|#...#",
  I: "###|.#.|.#.|.#.|.#.|.#.|###",
  J: "..###|...#.|...#.|...#.|...#.|#..#.|.##..",
  K: "#...#|#..#.|#.#..|##...|#.#..|#..#.|#...#",
  L: "#....|#....|#....|#....|#....|#....|#####",
  M: "#...#|##.##|#.#.#|#.#.#|#...#|#...#|#...#",
  N: "#...#|##..#|##..#|#.#.#|#..##|#..##|#...#",
  O: ".###.|#...#|#...#|#...#|#...#|#...#|.###.",
  P: "####.|#...#|#...#|####.|#....|#....|#....",
  Q: ".###.|#...#|#...#|#...#|#.#.#|#..#.|.##.#",
  R: "####.|#...#|#...#|####.|#.#..|#..#.|#...#",
  S: ".####|#....|#....|.###.|....#|....#|####.",
  T: "#####|..#..|..#..|..#..|..#..|..#..|..#..",
  U: "#...#|#...#|#...#|#...#|#...#|#...#|.###.",
  V: "#...#|#...#|#...#|#...#|#...#|.#.#.|..#..",
  W: "#...#|#...#|#...#|#.#.#|#.#.#|##.##|#...#",
  X: "#...#|#...#|.#.#.|..#..|.#.#.|#...#|#...#",
  Y: "#...#|#...#|.#.#.|..#..|..#..|..#..|..#..",
  Z: "#####|....#|...#.|..#..|.#...|#....|#####",
  Đ: ".####.|.#...#|.#...#|###..#|.#...#|.#...#|.####.",
  $: "..#..|.####|#.#..|.###.|..#.#|####.|..#..",
  "€": "..###|.#...|####.|.#...|####.|.#...|..###",
  "£": "..##.|.#..#|.#...|###..|.#...|.#...|#####",
  "%": "##..#|##..#|...#.|..#..|.#...|#..##|#..##",
  "&": ".##..|#..#.|#.#..|.#...|#.#.#|#..#.|.##.#",
  "+": "...|...|.#.|###|.#.|...|...",
  "-": "...|...|...|###|...|...|...",
  "/": "....#|....#|...#.|..#..|.#...|#....|#....",
  ".": ".|.|.|.|.|.|#",
  ",": "..|..|..|..|..|.#|#.",
  ":": ".|.|#|.|#|.|.",
  "!": "#|#|#|#|#|.|#",
  "?": ".###.|#...#|....#|...#.|..#..|.....|..#..",
  "'": "#|#|.|.|.|.|.",
  "#": ".#.#.|.#.#.|#####|.#.#.|#####|.#.#.|.#.#.",
}

const above: Readonly<Record<string, string>> = {
  "\u0300": "#..|.#.",
  "\u0301": "..#|.#.",
  "\u0302": ".#.|#.#",
  "\u0303": ".#.#|#.#.",
  "\u0304": "###",
  "\u0306": "#.#|.#.",
  "\u0307": "#",
  "\u0308": "#.#",
  "\u0309": "##|.#",
  "\u030a": "###|#.#|###",
  "\u030b": ".#.#|#.#.",
  "\u030c": "#.#|.#.",
}
const below: Readonly<Record<string, string>> = { "\u0323": "#", "\u0327": ".#|#.", "\u0328": "#.|.#" }
const horn = "\u031b"

const letterTall = rowsOf.A!.split("|").length
const marked = /\p{M}/u

export type Dot = readonly [across: number, up: number]
export type Drawn = { readonly wide: number; readonly dots: readonly Dot[] }

const dotsOf = (rows: readonly string[]) =>
  rows.flatMap((row, at) => [...row].flatMap((cell, x) => (cell === "#" ? [[x, rows.length - 1 - at] as const] : [])))

export const plain = (text: string) => text.normalize("NFD").replace(/đ/gu, "Đ").toUpperCase()

export function letterDots(cluster: string): Drawn | undefined {
  const [base = "", ...marks] = [...cluster]
  const rows = rowsOf[base]?.split("|")
  if (rows === undefined) return undefined
  const wide = rows[0]!.length
  const dots: Dot[] = [...dotsOf(rows)]
  let top = letterTall + 1
  for (const mark of marks) {
    if (mark === horn) {
      dots.push([wide, letterTall], [wide, letterTall - 1])
      continue
    }
    const over = above[mark]?.split("|")
    const under = below[mark]?.split("|")
    const shape = over ?? under
    if (shape === undefined) return undefined
    const left = Math.floor((wide - shape[0]!.length) / 2)
    const lift = over === undefined ? -1 - shape.length : top
    dots.push(...dotsOf(shape).map(([x, y]) => [x + left, y + lift] as const))
    if (over !== undefined) top += shape.length + 1
  }
  return { wide: Math.max(wide, ...dots.map(([x]) => x + 1)), dots }
}

export function clustersOf(text: string): readonly string[] {
  const clusters: string[] = []
  for (const each of plain(text))
    if (marked.test(each) && clusters.length > 0) clusters[clusters.length - 1] += each
    else clusters.push(each)
  return clusters
}
