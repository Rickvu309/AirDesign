import type { PhotoRecipe } from "@airdesign/catalog"

import { clamp, smooth } from "./photo-color.js"
import { type Pixels, shrunk, throughTable } from "./photo-pixels.js"
import { castOf, type PhotoStats, statsOf, type Tint } from "./photo-stats.js"
import { type Grade, type Knots, labOfBytes, tableOf, tablePoints, toned, untouched } from "./photo-tone.js"

const judgedSide = 256
const unseen = 0.015

type Auto = { readonly grade: Grade; readonly product: number }

function balanceOf(stats: PhotoStats, product: number, colored: number): Tint {
  const [a, b] = castOf(stats)
  const size = Math.hypot(a, b)
  const sure =
    smooth(0.05, 0.2, stats.neutral) *
    (1 - smooth(0.022, 0.045, stats.neutralSpread)) *
    smooth(0.6, 0.75, stats.neutralLight) *
    (1 - smooth(0.012, 0.026, Math.abs(a))) *
    (1 - colored)
  const amount = sure * (0.85 + 0.15 * product) * smooth(0.003, 0.009, size)
  const most = (b > 0 ? 0.026 : 0.01) + 0.012 * product
  const share = amount * Math.min(1, most / Math.max(size * amount, 1e-6))
  return [a * share, b * share]
}

function levelsOf(stats: PhotoStats, product: number, mood: number, moody: number): Pick<Grade, "black" | "white"> {
  const { p005, p05, p95, p995 } = stats
  const flat = smooth(0.25, 0.36, p005) * (1 - smooth(0.35, 0.6, p95 - p05))
  const top = p995 + (p95 - p995) * product
  return {
    black: clamp(p005 - 0.12, 0, 0.07 + 0.16 * flat) * (1 - 0.5 * product) * (1 - 0.75 * moody),
    white: 1 - clamp(0.97 - top, 0, 0.24) * (0.75 + 0.25 * product) * mood,
  }
}

function gammaOf(stats: PhotoStats, levels: Pick<Grade, "black" | "white">, product: number, mood: number): number {
  const only = { ...untouched, ...levels }
  const middle = toned(only, stats.p50)
  const high = toned(only, stats.p95)
  const wanted =
    middle < 0.52
      ? middle + 0.45 * (0.52 - middle) * mood * (1 - smooth(0.86, 0.97, high) * 0.6)
      : middle > 0.86 && product === 0
        ? middle + 0.3 * (0.86 - middle)
        : middle
  const gamma = Math.log(wanted) / Math.log(middle)
  return Number.isFinite(gamma) ? clamp(gamma, 0.75, 1.15) : 1
}

function change(before: Pixels, after: Pixels): number {
  let sum = 0
  for (let at = 0; at < before.data.length; at += 4) {
    const [l, a, b] = labOfBytes(before.data[at]!, before.data[at + 1]!, before.data[at + 2]!)
    const [m, c, d] = labOfBytes(after.data[at]!, after.data[at + 1]!, after.data[at + 2]!)
    sum += Math.hypot(m - l, 2 * (c - a), 2 * (d - b))
  }
  return sum / (before.data.length / 4)
}

export function autoLight(small: Pixels): Auto {
  const stats = statsOf(small)
  const colored = smooth(0.07, 0.12, stats.topChroma)
  const night = (1 - smooth(0.02, 0.1, stats.p05)) * (1 - smooth(0.45, 0.6, stats.p50))
  const skin = smooth(0.04, 0.1, stats.lit) * (1 - smooth(0.5, 0.62, stats.p50))
  const moody = Math.max(colored, night)
  const mood = 1 - 0.75 * Math.max(moody, skin)
  const product = smooth(0.6, 0.85, stats.plain)
  const levels = levelsOf(stats, product, mood, moody)
  const lit = { ...untouched, ...levels, gamma: gammaOf(stats, levels, product, mood) }
  const range = toned(lit, stats.p95) - toned(lit, stats.p05)
  const grade: Grade = {
    ...lit,
    cast: balanceOf(stats, product, colored),
    pivot: clamp(toned(lit, stats.p50), 0.4, 0.65),
    contrast: 0.35 * (1 - smooth(0.35, 0.65, range)) * mood * (1 - product),
    vibrance:
      0.18 *
      (1 - smooth(0.2, 0.4, stats.dark)) *
      (1 - smooth(0.03, 0.06, stats.meanChroma)) *
      smooth(0.012, 0.02, stats.meanChroma) *
      mood *
      (1 - product),
  }
  const seen = change(small, throughTable(small, tableOf([grade]), tablePoints))
  return { grade: seen < unseen && Math.hypot(...grade.cast) < 0.006 ? untouched : grade, product }
}

type Look = {
  readonly tones: readonly number[]
  readonly cast: Tint
  readonly sure: number
  readonly chroma: number
  readonly skin: number
}

function lookOf(small: Pixels): Look {
  const stats = statsOf(small)
  const cast = castOf(stats)
  const sure =
    smooth(0.05, 0.2, stats.neutral) *
    (1 - smooth(0.022, 0.05, stats.neutralSpread)) *
    smooth(0.55, 0.72, stats.neutralLight) *
    (1 - smooth(0.016, 0.03, Math.abs(cast[0]))) *
    (1 - smooth(0.07, 0.12, stats.topChroma))
  return {
    tones: [stats.p05, stats.p25, stats.p50, stats.p75, stats.p95],
    cast,
    sure,
    chroma: stats.meanChroma,
    skin: smooth(0.02, 0.06, stats.lit),
  }
}

function curveTo(own: Look, wanted: Look, product: number): Knots {
  const most = 0.07 * (1 - 0.4 * own.skin)
  const from = [0]
  const to = [0]
  for (const [at, tone] of own.tones.entries()) {
    const moved = clamp((wanted.tones[at]! - tone) * 0.55, -most, most)
    const target = tone + (moved < 0 ? moved * (1 - product) : moved)
    const run = tone - from.at(-1)!
    if (run < 0.06) continue
    to.push(to.at(-1)! + clamp(target - to.at(-1)!, 0.6 * run, 1.6 * run))
    from.push(tone)
  }
  while (from.length > 1 && (1 - from.at(-1)! < 0.04 || 1 - to.at(-1)! < 0.35 * (1 - from.at(-1)!))) {
    from.pop()
    to.pop()
  }
  return { from: [...from, 1], to: [...to, 1] }
}

export function lookMatched(small: Pixels, like: Pixels): Grade {
  const { grade, product } = autoLight(small)
  const settled = (pixels: Pixels, own: Grade) => throughTable(pixels, tableOf([own]), tablePoints)
  const own = lookOf(settled(small, grade))
  const wanted = lookOf(settled(like, autoLight(like).grade))
  const sure = Math.min(own.sure, wanted.sure)
  const [a, b] = [(own.cast[0] - wanted.cast[0]) * sure, (own.cast[1] - wanted.cast[1]) * sure]
  const step = Math.min(1, 0.022 / Math.max(Math.hypot(a, b), 1e-6))
  const cast = [grade.cast[0] + a * step, grade.cast[1] + b * step] as const
  const most = Math.min(1, (cast[1] > 0 ? 0.03 : 0.012) / Math.max(Math.hypot(...cast), 1e-6))
  const strength = clamp(Math.sqrt(wanted.chroma / Math.max(own.chroma, 1e-4)), 0.8, 1.15)
  return {
    ...grade,
    curve: curveTo(own, wanted, product),
    cast: [cast[0] * most, cast[1] * most],
    saturation: 1 + (strength - 1) * smooth(0.008, 0.02, own.chroma),
  }
}

export function byHand(sliders: Exclude<NonNullable<PhotoRecipe["light"]>, "auto">): Grade {
  const { exposure = 0, contrast = 0, warmth = 0, saturation = 0 } = sliders
  return {
    ...untouched,
    gamma: 2 ** (-exposure / 100),
    contrast: (0.45 * contrast) / 100,
    cast: [(-0.008 * warmth) / 100, (-0.04 * warmth) / 100],
    saturation: 1 + Math.max(0, saturation) / 100,
    chroma: 1 + Math.min(0, saturation) / 100,
  }
}

const partly = (grade: Grade, share: number): Grade =>
  grade === untouched || share === 1 ? grade : { ...grade, share }

export function gradesOf(
  recipe: Pick<PhotoRecipe, "light" | "look">,
  judged: Pixels,
  like: Pixels | undefined,
): readonly Grade[] {
  const { light } = recipe
  const share = light === "auto" ? 1 : (light?.auto ?? 0) / 100
  const small = shrunk(judged, judgedSide)
  const first =
    like !== undefined
      ? lookMatched(small, shrunk(like, judgedSide))
      : share > 0
        ? partly(autoLight(small).grade, share)
        : untouched
  const { auto: _auto, ...hand } = typeof light === "object" ? light : {}
  const byHandAsked = Object.values(hand).some((value) => value !== 0)
  return [first, byHandAsked ? byHand(hand) : untouched].filter((grade) => grade !== untouched)
}
