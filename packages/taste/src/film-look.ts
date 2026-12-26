import * as doom from "@airdesign/doom"

import { inkArt } from "./film-ink-art.js"

export const filmMusic = ["calm", "juice", "midnight", "parade", "none"] as const
export const filmSounds = ["none", "hit", "slice", "glass", "flutter", "rise", "drop", "breath"] as const
export const filmFaces = ["anton", "archivo", "bodoni", "newsreader", "geist"] as const
export const filmSets = [
  "avalanche",
  "bubbles",
  "leap",
  "place",
  "poster",
  "round",
  "screen",
  "thread",
  "tray",
] as const

const placed = /^(.+)-r[0-9a-f]{8}$/
const painted = /^(.+)-p([0-9a-f]{6})$/

export const paintedPhoto = (photo: string, paint: doom.Hex): string => `${photo}-p${paint.slice(1)}`

export const readPhoto = (photo: string, depth: string): string => `${photo}-r${depth.slice(0, 8)}`

export const placeBehind = (id: string): string | undefined => placed.exec(id)?.[1]

export function photoBehind(id: string): { readonly photo: string; readonly paint?: doom.Hex } {
  const [, photo, ink] = painted.exec(id) ?? []
  return photo === undefined ? { photo: id } : { photo, paint: `#${ink!}` }
}

type Hsv = { readonly hue: number; readonly saturation: number; readonly value: number }

function hsvOf(rgb: readonly number[]): Hsv {
  const [red, green, blue] = rgb.map((channel) => channel / 255) as [number, number, number]
  const high = Math.max(red, green, blue)
  const delta = high - Math.min(red, green, blue)
  const sector =
    delta === 0
      ? 0
      : high === red
        ? ((green - blue) / delta + 6) % 6
        : high === green
          ? (blue - red) / delta + 2
          : (red - green) / delta + 4
  return { hue: sector * 60, saturation: high === 0 ? 0 : delta / high, value: high }
}

function hexOf(hue: number, saturation: number, value: number): doom.Hex {
  const channel = (offset: number) => {
    const at = (offset + (((hue % 360) + 360) % 360) / 60) % 6
    return value - value * saturation * Math.max(0, Math.min(at, 4 - at, 1))
  }
  const parts = [5, 3, 1].map((offset) =>
    Math.round(channel(offset) * 255)
      .toString(16)
      .padStart(2, "0"),
  )
  return `#${parts.join("")}`
}

const seen = 200
const apart = 80
const strongest = 5

function strongestOf(pixels: ArrayLike<number>): readonly (readonly number[])[] {
  const bins = new Map<number, [number, number, number, number]>()
  for (let at = 0; at < pixels.length; at += 4) {
    if (pixels[at + 3]! < seen) continue
    const rgb = [pixels[at]!, pixels[at + 1]!, pixels[at + 2]!] as const
    const most = Math.max(...rgb)
    const vivid = most === 0 ? 0 : (most - Math.min(...rgb)) / most
    const weight = 0.15 + vivid * vivid * 1.4
    const key = ((rgb[0] >> 5) << 10) | ((rgb[1] >> 5) << 5) | (rgb[2] >> 5)
    const bin = bins.get(key) ?? [0, 0, 0, 0]
    bins.set(key, [bin[0] + weight, bin[1] + rgb[0] * weight, bin[2] + rgb[1] * weight, bin[3] + rgb[2] * weight])
  }
  const found: (readonly number[])[] = []
  for (const [weight, ...sums] of [...bins.values()].sort(([one], [other]) => other - one)) {
    const color = sums.map((sum) => sum / weight)
    if (found.every((other) => Math.hypot(...color.map((part, at) => part - other[at]!)) > apart)) found.push(color)
    if (found.length === strongest) break
  }
  return found.map((color) => color.map(Math.round))
}

const grey = 0.12
const greyHues = [14, 205] as const
const otherSide = 150
const between = (one: number, other: number) => Math.abs(((((one - other) % 360) + 540) % 360) - 180)

export function photoColors(pixels: ArrayLike<number>): readonly doom.Hex[] {
  const loud = strongestOf(pixels)
    .map(hsvOf)
    .map((color) => ({ ...color, chroma: color.saturation * color.value }))
    .sort((one, other) => other.chroma - one.chroma)
  const lead = loud.find(({ chroma }) => chroma >= grey)
  const second = loud.find(({ chroma, hue }) => chroma >= grey && between(hue, lead?.hue ?? hue) > 34)
  const main = lead?.hue ?? greyHues[0]
  const other = lead === undefined ? greyHues[1] : (second?.hue ?? main + otherSide)
  return [
    hexOf(main, 0.88, 0.96),
    hexOf(other, 0.25, 0.89),
    hexOf(other, 0.75, 0.21),
    hexOf(main + 32, 0.77, 0.94),
    hexOf(main, 0.03, 0.95),
  ]
}

type Shot = Pick<doom.FilmShot, "actors" | "camera">
type Camera = Shot["camera"]
type Eye = Camera["from"]
type Pattern = Shot["actors"][number]["clone"]["how"]

const eye = (az: number, el: number, far: number, more: Partial<Eye>): Eye => ({
  az,
  el,
  far,
  mm: 50,
  x: 0,
  y: 0,
  roll: 0,
  ...more,
})

const near = 4.4
function distanceTo({ actors: [first] }: Shot): number {
  if (first === undefined) return near
  const { how, n } = first.clone
  const wide = Math.sqrt(n)
  const stands: Partial<Record<Pattern, number>> = {
    one: near,
    word: 13,
    tunnel: 6,
    swarm: 9,
    rain: 6,
    sphere: 8.5,
    spiral: 8,
    avalanche: 7,
    ring: n <= 40 ? Math.max(5.4, n * 0.42) : 4 + 1.15 * wide,
    sun: 1.5 + wide * 0.78,
  }
  return Math.min(24, Math.max(3.4, (stands[how] ?? 1.5 + wide * 0.72) * first.size))
}

type Look = Omit<Partial<Eye>, "far"> & { readonly near: number }
const lenses: Partial<Record<Pattern, number>> = { word: 35, swarm: 35, avalanche: 35, tunnel: 26 }
const views = {
  push: [{ az: -6, near: 1.25 }, { az: 4, near: 0.72 }, "push"],
  pull: [{ az: 6, el: 4, near: 0.5 }, { az: -8, el: 14, near: 1.15 }, "glide"],
  circle: [{ az: -62, el: 14, near: 1 }, { az: 48, el: 10, near: 1 }, "glide"],
  low: [{ az: -18, el: -4, mm: 28, near: 0.62 }, { az: 12, el: 2, mm: 28, near: 0.5 }, "push"],
  above: [{ az: -10, el: 78, near: 1.1 }, { az: 14, el: 34, near: 1 }, "glide"],
  whip: [{ az: -75, el: 6, near: 1.2 }, { az: 6, near: 0.85 }, "whip"],
  tilt: [{ az: -16, roll: -14, near: 1 }, { az: 14, roll: 12, near: 0.8 }, "even"],
  hold: [{ near: 0.95 }, { near: 0.92 }, "even"],
} as const satisfies Readonly<Record<string, readonly [from: Look, to: Look, ease: Camera["ease"]]>>

type FilmCamera = keyof typeof views
export const filmCameras = Object.keys(views) as readonly FilmCamera[]

export function filmCamera(name: FilmCamera, shot: Shot): Camera {
  const [from, to, ease] = views[name]
  const distance = distanceTo(shot)
  const [lead] = shot.actors
  const at = ({ near: share, ...look }: Look): Eye =>
    eye(0, 8, distance * share, { mm: lenses[lead?.clone.how ?? "one"] ?? 50, y: shot.camera.to.y, ...look })
  return { from: at(from), to: at(to), ease }
}

const readable = 2

export function filmInk(ink: doom.Hex, ground: doom.Hex, colors: readonly doom.Hex[]): doom.Hex {
  const strength = (each: doom.Hex) => doom.contrastRatio(doom.channels(each), doom.channels(ground))
  if (strength(ink) >= readable) return ink
  return [...colors, ...inkArt].reduce((held, each) => (strength(each) > strength(held) ? each : held))
}
