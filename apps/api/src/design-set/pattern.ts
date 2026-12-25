import { dark, looked, white } from "./colors-art.js"

export type Pattern = {
  readonly mode: string
  readonly width: number
  readonly height: number
  readonly stroke: number
  readonly layers: readonly string[]
}

type Size = { readonly width: number; readonly height: number }

const shortSide = 120
const mostScale = 4
const sample = { width: 480, height: 360 } as const
const overlap = 0.5

const scaleOf = ({ width, height }: Pattern) => Math.min(mostScale, Math.max(1, shortSide / Math.min(width, height)))

const tileOf = (pattern: Pattern) => ({
  width: Math.round(pattern.width * scaleOf(pattern)),
  height: Math.round(pattern.height * scaleOf(pattern)),
})

const sheetSide = 1600

export const sheetOf = (pattern: Pattern) => {
  const { width, height } = tileOf(pattern)
  if (Math.min(width, height) >= sheetSide / 2) return { width: sheetSide, height: sheetSide, tile: sheetSide / width }
  return { width: width * Math.round(sheetSide / width), height: height * Math.round(sheetSide / height), tile: 1 }
}

const lightOf = (color: string) =>
  [0.299, 0.587, 0.114].reduce(
    (sum, part, at) => sum + part * Number.parseInt(color.slice(1 + at * 2, 3 + at * 2), 16),
    0,
  )

const colorsOf = (colors: readonly string[]): readonly string[] =>
  colors.length === 0 ? looked : colors.length === 1 ? [colors[0]!, lightOf(colors[0]!) > 140 ? dark : white] : colors

function drawn({ mode, stroke, layers }: Pattern, inks: readonly string[]): string {
  const joined = mode === "stroke-join"
  return layers
    .map((layer, at) => {
      const ink = inks[at % inks.length]!
      const paint =
        mode === "fill"
          ? `fill="${ink}" stroke="none"`
          : `fill="none" stroke="${ink}" stroke-width="${String(Math.min(stroke, joined ? 1 : 3))}" stroke-linecap="${joined ? "square" : "round"}"`
      return `<g ${paint}>${layer}</g>`
    })
    .join("")
}

function repeated(pattern: Pattern, colors: readonly string[], sheet: Size, tile: Size): string {
  const [ground, ...inks] = colorsOf(colors)
  const across = Array.from({ length: Math.ceil(sheet.width / tile.width) }, (_, at) => at)
  const down = Array.from({ length: Math.ceil(sheet.height / tile.height) }, (_, at) => at)
  const grown = `scale(${String((tile.width + overlap) / pattern.width)} ${String((tile.height + overlap) / pattern.height)})`
  const copies = down.flatMap((row) =>
    across.map(
      (column) =>
        `<use href="#tile" transform="translate(${String(column * tile.width)} ${String(row * tile.height)}) ${grown}"/>`,
    ),
  )
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${String(sheet.width)}" height="${String(sheet.height)}" viewBox="0 0 ${String(sheet.width)} ${String(sheet.height)}"><defs><clipPath id="edge"><rect width="${String(pattern.width)}" height="${String(pattern.height)}"/></clipPath><g id="tile" clip-path="url(#edge)">${drawn(pattern, inks)}</g></defs><rect width="${String(sheet.width)}" height="${String(sheet.height)}" fill="${ground}"/>${copies.join("")}</svg>`
}

export function patternSheet(pattern: Pattern, colors: readonly string[]): string {
  const tile = tileOf(pattern)
  const sheet = sheetOf(pattern)
  return repeated(pattern, colors, sheet, { width: tile.width * sheet.tile, height: tile.height * sheet.tile })
}

export function patternSample(pattern: Pattern, colors: readonly string[]): string {
  const tile = tileOf(pattern)
  const shrink = Math.min(1, sample.height / tile.height)
  return repeated(pattern, colors, sample, { width: tile.width * shrink, height: tile.height * shrink })
}
