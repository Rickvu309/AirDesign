import { colourAt } from "./drawn.ts"
import { apart, type Bitmap, type Box, type Edge, type Fill, middleOf, type Rgb, type Shade } from "./kinds.ts"

const probes = 41
const reach = 48
const differs = 5
const onLine = 7

type Side = {
  readonly colours: readonly Rgb[]
  readonly behind: readonly Rgb[]
  readonly shown: number
  readonly dash: Rgb | null
}

function sideOf({ rgb, width, height }: Bitmap, { x, y, w, h }: Box, side: number, own: Rgb, under: Fill): Side {
  const upright = side % 2 === 1
  const long = upright ? h : w
  const spots = Array.from({ length: Math.min(probes, Math.max(5, long >> 1)) }, (_, at) => at)
  const cellAt = (spot: number, far: number) => {
    const along = Math.floor(long * (0.22 + (0.56 * (spot + 0.5)) / spots.length))
    const column = side === 1 ? x + w + far : side === 3 ? x - 1 - far : x + along
    const row = side === 2 ? y + h + far : side === 0 ? y - 1 - far : y + along
    return column < 0 || row < 0 || column >= width || row >= height ? -1 : row * width + column
  }
  const colours: Rgb[] = []
  const behind: Rgb[] = []
  for (let far = 0; far < reach; far += 1) {
    const cells = spots.map((spot) => cellAt(spot, far)).filter((cell) => cell >= 0)
    if (cells.length === 0) break
    const middle = (part: number) => middleOf(cells.map((cell) => rgb[cell * 3 + part]!))
    colours.push([middle(0), middle(1), middle(2)])
    const cell = cells[cells.length >> 1]!
    const under3 = [0, 1, 2].map((part) => colourAt(under, cell % width, Math.floor(cell / width), part))
    behind.push(under3 as unknown as Rgb)
  }
  const near = spots.map((spot) => cellAt(spot, 0)).filter((cell) => cell >= 0)
  const odd = near.filter(
    (cell) => apart(rgb, cell * 3, own, 0) > differs && apart(rgb, cell * 3, behind[0]!, 0) > differs,
  )
  const shown = odd.length / Math.max(1, near.length)
  const middle = (part: number) => middleOf(odd.map((cell) => rgb[cell * 3 + part]!))
  return { colours, behind, shown, dash: shown < 0.3 ? null : [middle(0), middle(1), middle(2)] }
}

function between(value: Rgb, from: Rgb, to: Rgb): { readonly share: number; readonly off: number } {
  const way = to.map((each, part) => each - from[part]!)
  const long = way.reduce((sum, each) => sum + each * each, 0)
  if (long < 60) return { share: 0, off: 255 }
  const share = value.reduce((sum, each, part) => sum + (each - from[part]!) * way[part]!, 0) / long
  return { share, off: Math.max(...value.map((each, part) => Math.abs(each - from[part]! - way[part]! * share))) }
}

type Rim = { readonly thick: number; readonly rgb: Rgb | null; readonly more: number; readonly shown: number }

function rimOf({ colours, behind, shown, dash }: Side, own: Rgb): Rim {
  const none = { thick: 0, rgb: null, more: 0, shown }
  const [first, second] = colours
  if (first === undefined) return none
  if (dash !== null && shown < 0.85 && between(dash, own, behind[0]!).off > onLine)
    return { thick: 1, rgb: dash, more: 0, shown }
  if (apart(first, 0, own, 0) <= differs || apart(first, 0, behind[0]!, 0) <= differs) return none
  const { share, off } = between(first, own, behind[0]!)
  const lasting = second !== undefined && apart(first, 0, second, 0) <= differs
  if (off < onLine && share > 0 && share < 1 && !lasting) return { ...none, more: 1 - share }
  let thick = 1
  while (thick < colours.length && thick < 9 && apart(first, 0, colours[thick]!, 0) <= 2 * differs) thick += 1
  return thick > 8 ? none : { thick, rgb: first, more: 0, shown }
}

const light = (rgb: ArrayLike<number>) => rgb[0]! * 0.3 + rgb[1]! * 0.59 + rgb[2]! * 0.11

function shadeOf(sides: readonly Side[], thick: number): Shade | null {
  const cast = sides.map(({ colours, behind }) => {
    const dark = colours.slice(thick + 1).map((rgb, far) => light(behind[far + thick + 1]!) - light(rgb))
    let far = 0
    while (far < dark.length && dark[far]! > 0.7 && (far === 0 || dark[far]! <= dark[far - 1]! + 1)) far += 1
    return { far, dark: dark[0] ?? 0, all: dark.length, ground: light(behind[0] ?? [0, 0, 0]) }
  })
  const [top, right, bottom, left] = cast as [Cast, Cast, Cast, Cast]
  type Cast = (typeof cast)[number]
  const aside = Math.max(left.far, right.far)
  if (bottom.far < 3 || bottom.far >= bottom.all || aside === 0 || bottom.ground < 60) return null
  const blur = Math.max(2, (bottom.far + (top.all > 0 ? top.far : aside)) / 2)
  const down = Math.max(0, bottom.far - blur)
  const most = Math.max(bottom.dark, left.dark, right.dark)
  const strength = Math.min(0.9, (most / bottom.ground) * (down > blur / 3 ? 1.3 : 1.8))
  return { rgb: [0, 0, 0], strength, blur, down }
}

export type Around = {
  readonly edge: Edge | null
  readonly shade: Shade | null
  readonly grown: readonly [number, number, number, number]
}

function dashesIn({ rgb, width }: Bitmap, { x, y, w, h }: Box, own: Rgb): Edge | null {
  const deepest = 4
  const found: Rgb[] = []
  const lines = [0, 1, 2, 3].map((side) => {
    const upright = side % 2 === 1
    const long = upright ? h : w
    const [from, to] = [Math.floor(long * 0.2), Math.floor(long * 0.8)]
    let deep = 0
    for (; deep < deepest; deep += 1) {
      const odd: number[] = []
      let turns = 0
      let last = false
      for (let along = from; along < to; along += 1) {
        const column = side === 1 ? x + w - 1 - deep : side === 3 ? x + deep : x + along
        const row = side === 2 ? y + h - 1 - deep : side === 0 ? y + deep : y + along
        const cell = row * width + column
        const other = apart(rgb, cell * 3, own, 0) > 3 * differs
        if (other) odd.push(cell)
        if (other !== last) turns += 1
        last = other
      }
      const share = odd.length / Math.max(1, to - from)
      if (turns < 6 || share < 0.3 || share > 0.85) break
      const middle = (part: number) => middleOf(odd.map((cell) => rgb[cell * 3 + part]!))
      found.push([middle(0), middle(1), middle(2)])
    }
    return deep
  })
  if (lines.filter((deep) => deep > 0).length < 3) return null
  return { rgb: found[0]!, thick: middleOf(lines), dashed: true }
}

export function aroundOf(picture: Bitmap, box: Box, own: Rgb, under: Fill): Around {
  const sides = [0, 1, 2, 3].map((side) => sideOf(picture, box, side, own, under))
  const [x, y] = [Math.max(0, Math.round(box.x)), Math.max(0, Math.round(box.y))]
  const w = Math.min(picture.width, Math.round(box.x + box.w)) - x
  const h = Math.min(picture.height, Math.round(box.y + box.h)) - y
  const dashes = dashesIn(picture, { x, y, w, h }, own)
  if (dashes !== null) return { edge: dashes, shade: shadeOf(sides, 0), grown: [0, 0, 0, 0] }
  const rims = sides.map((side) => rimOf(side, own))
  const open = rims.filter((_, side) => sides[side]!.colours.length > 0)
  const all = open.filter(({ rgb }) => rgb !== null)
  const middle = [0, 1, 2].map((part) => middleOf(all.map(({ rgb }) => rgb![part]!)))
  const bordered = all.filter(({ rgb }) => apart(rgb!, 0, middle, 0) < 4 * differs)
  const thick = middleOf(bordered.map((rim) => rim.thick))
  const lined = open.length > 1 && bordered.length >= Math.max(2, open.length - 1)
  const dashed = bordered.every(({ shown }) => shown < 0.85)
  const edge = lined ? { rgb: bordered[0]!.rgb!, thick, dashed } : null
  const grown = rims.map((rim) => (edge === null ? rim.more : thick)) as unknown as Around["grown"]
  return { edge, shade: shadeOf(sides, edge?.thick ?? 0), grown }
}
