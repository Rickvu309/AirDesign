export type Picture = { readonly width: number; readonly height: number; readonly data: ArrayLike<number> }
export type Rgb = readonly [number, number, number]
export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type IconWant = { readonly name: string; readonly box: Box; readonly want: readonly Rgb[] }
export type IconPage = { readonly background: Rgb; readonly icons: readonly IconWant[] }

const slide = { w: 1920, h: 1080 }
const side = 120
export const iconSide = side

export function corpusBoxes(count: number): readonly Box[] {
  return Array.from({ length: count }, (_, at) => ({
    x: 60 + (at % 10) * 184,
    y: 50 + Math.floor(at / 10) * 170,
    w: side,
    h: side,
  }))
}

export const fractionOf = (box: Box): Box => ({
  x: box.x / slide.w,
  y: box.y / slide.h,
  w: box.w / slide.w,
  h: box.h / slide.h,
})

export const rgbOf = (hex: string): Rgb => [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16)) as never
export const rgbText = (rgb: Rgb): string => `rgb(${rgb.join(" ")})`
export const distance = (a: Rgb, b: Rgb): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

const blankLine = 12
const clearLine = 40
const whiteLine = 230
export const inkFloor = 0.02
export const colorReach = 40
const paletteShare = 0.05

type Bins = Map<string, { count: number; sum: [number, number, number] }>

function binned(bins: Bins, pixel: Rgb): void {
  const key = pixel.map((part) => part >> 4).join(",")
  const bin = bins.get(key) ?? { count: 0, sum: [0, 0, 0] }
  bin.count += 1
  bin.sum = [bin.sum[0] + pixel[0], bin.sum[1] + pixel[1], bin.sum[2] + pixel[2]]
  bins.set(key, bin)
}

function ranked(bins: Bins): readonly { readonly share: number; readonly rgb: Rgb }[] {
  const total = [...bins.values()].reduce((sum, bin) => sum + bin.count, 0)
  return [...bins.values()]
    .sort((a, b) => b.count - a.count)
    .map((bin) => ({
      share: bin.count / total,
      rgb: bin.sum.map((part) => Math.round(part / bin.count)) as never as Rgb,
    }))
}

export function iconPaint(
  picture: Picture,
  box: Box,
  background: Rgb,
  channels = 4,
): { readonly ink: number; readonly dominant: Rgb | null; readonly palette: readonly Rgb[] } {
  const left = Math.round(box.x * picture.width)
  const top = Math.round(box.y * picture.height)
  const right = Math.round((box.x + box.w) * picture.width)
  const bottom = Math.round((box.y + box.h) * picture.height)
  const area = Math.max(1, (right - left) * (bottom - top))
  let ink = 0
  const near: Bins = new Map()
  const clear: Bins = new Map()
  for (let y = top; y < bottom; y += 1)
    for (let x = left; x < right; x += 1) {
      const at = (y * picture.width + x) * channels
      const pixel: Rgb = [picture.data[at] ?? 0, picture.data[at + 1] ?? 0, picture.data[at + 2] ?? 0]
      const off = distance(pixel, background)
      if (off < blankLine) continue
      ink += 1
      if (pixel.every((part) => part > whiteLine)) continue
      binned(off < clearLine ? near : clear, pixel)
    }
  const counted = [...clear.values()].reduce((sum, bin) => sum + bin.count, 0)
  const colors = ranked(counted >= area * inkFloor ? clear : near)
  return {
    ink: ink / area,
    dominant: colors[0]?.rgb ?? null,
    palette: colors.filter((bin, at) => at === 0 || bin.share >= paletteShare).map((bin) => bin.rgb),
  }
}

export function iconFaults(where: string, picture: Picture, page: IconPage, channels = 4): readonly string[] {
  const background = page.background
  return page.icons.flatMap(({ name, box, want }) => {
    const { ink, dominant } = iconPaint(picture, box, background, channels)
    if (ink < inkFloor) return [`${where}: ${name} paints blank (${(ink * 100).toFixed(1)}% ink)`]
    if (dominant === null) return [`${where}: ${name} paints only white`]
    const off = Math.min(...want.map((color) => distance(dominant, color)))
    return off > colorReach
      ? [`${where}: ${name} paints ${rgbText(dominant)}, not ${want.map(rgbText).join(" or ")} (off ${off.toFixed(0)})`]
      : []
  })
}

type IconNode = readonly [string, Readonly<Record<string, unknown>>, (readonly IconNode[])?]
const camel = new Set(["viewBox", "gradientUnits", "gradientTransform", "maskUnits", "href"])
const attributeName = (name: string) => (camel.has(name) ? name : name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`))

export function standaloneSvg(icon: { readonly viewBox: string; readonly nodes: readonly IconNode[] }): string {
  const element = ([tag, attributes, children]: IconNode): string =>
    `<${tag}${Object.entries(attributes)
      .map(([name, value]) => ` ${attributeName(name)}="${String(value).replaceAll('"', "&quot;")}"`)
      .join("")}>${(children ?? []).map(element).join("")}</${tag}>`
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${icon.viewBox}" width="${String(side)}" height="${String(side)}">${icon.nodes.map(element).join("")}</svg>`
}
