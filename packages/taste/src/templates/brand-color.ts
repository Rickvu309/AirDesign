import { channels, contrastRatio, type Rgb } from "@airdesign/doom"
import type { Hex } from "@airdesign/doom"
import type { Theme } from "@airdesign/doom"

export const accentContrast = { text: 4.5, fill: 3 } as const

const opaque = 128
const darkest = 40
const lightest = 225
const leastChroma = 48
const leastInk = 0.02
const step = 1 / 1000

const hexOf = (rgb: Rgb): Hex =>
  `#${rgb
    .map((part) =>
      Math.round(Math.max(0, Math.min(255, part)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`

export function brandColor(pixels: ArrayLike<number>, channelCount: number): Hex | undefined {
  const buckets = new Map<number, { count: number; exact: Map<number, number> }>()
  let ink = 0
  for (let at = 0; at + channelCount - 1 < pixels.length; at += channelCount) {
    if (channelCount === 4 && (pixels[at + 3] ?? 0) < opaque) continue
    ink += 1
    const r = pixels[at] ?? 0
    const g = pixels[at + 1] ?? 0
    const b = pixels[at + 2] ?? 0
    const most = Math.max(r, g, b)
    const least = Math.min(r, g, b)
    if (most <= darkest || least >= lightest || most - least < leastChroma) continue
    const key = ((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4)
    const bucket = buckets.get(key) ?? { count: 0, exact: new Map<number, number>() }
    const exact = (r << 16) | (g << 8) | b
    bucket.count += 1
    bucket.exact.set(exact, (bucket.exact.get(exact) ?? 0) + 1)
    buckets.set(key, bucket)
  }
  let best: { count: number; exact: Map<number, number> } | undefined
  for (const bucket of buckets.values()) if (best === undefined || bucket.count > best.count) best = bucket
  if (best === undefined || best.count < ink * leastInk) return undefined
  const [color] = [...best.exact].reduce((top, each) => (each[1] > top[1] ? each : top))
  return hexOf([color >> 16, (color >> 8) & 255, color & 255])
}

type Hsl = { readonly h: number; readonly s: number; readonly l: number }

export function hueOf([r, g, b]: Rgb): Hsl {
  const [red, green, blue] = [r / 255, g / 255, b / 255]
  const most = Math.max(red, green, blue)
  const least = Math.min(red, green, blue)
  const l = (most + least) / 2
  const chroma = most - least
  if (chroma === 0) return { h: 0, s: 0, l }
  const s = chroma / (1 - Math.abs(2 * l - 1))
  const h =
    most === red
      ? ((green - blue) / chroma + 6) % 6
      : most === green
        ? (blue - red) / chroma + 2
        : (red - green) / chroma + 4
  return { h: h * 60, s, l }
}

function rgbOf({ h, s, l }: Hsl): Rgb {
  const chroma = (1 - Math.abs(2 * l - 1)) * s
  const side = chroma * (1 - Math.abs(((h / 60) % 2) - 1))
  const base = l - chroma / 2
  const sector = Math.floor(h / 60) % 6
  const [r, g, b] = [
    [chroma, side, 0],
    [side, chroma, 0],
    [0, chroma, side],
    [0, side, chroma],
    [side, 0, chroma],
    [chroma, 0, side],
  ][sector] as [number, number, number]
  return [(r + base) * 255, (g + base) * 255, (b + base) * 255]
}

export function accentRatios(accent: Hex, theme: Theme): { readonly text: number; readonly fill: number } {
  const color = channels(accent)
  const background = channels(theme.colors.background)
  const panel = channels(theme.colors.background2)
  return {
    text: contrastRatio(color, background),
    fill: Math.min(contrastRatio(color, background), contrastRatio(color, panel)),
  }
}

const passes = (accent: Hex, theme: Theme) => {
  const ratios = accentRatios(accent, theme)
  return ratios.text >= accentContrast.text && ratios.fill >= accentContrast.fill
}

export function readableAccent(brand: Hex, theme: Theme): Hex | undefined {
  const exact = brand.toLowerCase() as Hex
  if (passes(exact, theme)) return exact
  const hsl = hueOf(channels(exact))
  const at = (l: number) => hexOf(rgbOf({ ...hsl, l }))
  for (let shift = step; shift <= 1; shift += step) {
    const darker = hsl.l - shift >= 0 ? at(hsl.l - shift) : undefined
    const lighter = hsl.l + shift <= 1 ? at(hsl.l + shift) : undefined
    if (darker !== undefined && passes(darker, theme)) return darker
    if (lighter !== undefined && passes(lighter, theme)) return lighter
    if (darker === undefined && lighter === undefined) return undefined
  }
  return undefined
}
