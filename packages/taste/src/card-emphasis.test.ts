import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { resolvedTree } from "./catalog/index.js"
import { onSlide } from "./testing/cards.js"
import { looks, partSamplesOf, sampleFrame } from "./testing/units.js"

const channel = (hex: doom.Hex, at: number) => Number.parseInt(hex.slice(at, at + 2), 16) / 255
const linear = (srgb: number) => (srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4)
const rgb = (hex: doom.Hex) => [1, 3, 5].map((at) => channel(hex, at))
const luminance = (color: readonly number[]) =>
  0.2126 * linear(color[0]!) + 0.7152 * linear(color[1]!) + 0.0722 * linear(color[2]!)
const contrast = (one: readonly number[], two: readonly number[]) => {
  const [dark, light] = [luminance(one), luminance(two)].toSorted((a, b) => a - b)
  return (light! + 0.05) / (dark! + 0.05)
}
function lab(color: readonly number[]) {
  const [r, g, b] = color.map(linear)
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116)
  const x = f((0.4124 * r! + 0.3576 * g! + 0.1805 * b!) / 0.95047)
  const y = f(0.2126 * r! + 0.7152 * g! + 0.0722 * b!)
  const z = f((0.0193 * r! + 0.1192 * g! + 0.9505 * b!) / 1.08883)
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)]
}
const apart = (one: readonly number[], two: readonly number[]) =>
  Math.hypot(...lab(one).map((value, k) => value - lab(two)[k]!))

function painted(paints: readonly doom.ResolvedPaint[], under: readonly number[]) {
  return paints.reduce((color, paint) => {
    if (paint.kind !== "solid") throw new Error(`a card paints only solid fills, not ${paint.kind}`)
    return rgb(paint.color).map((value, k) => color[k]! * (1 - paint.opacity) + value * paint.opacity)
  }, under)
}

const runsIn = (layer: doom.Resolved): readonly doom.ResolvedRun[] => [
  ...(layer.text?.lines.flatMap((line) => line.runs) ?? []),
  ...layer.children.flatMap(runsIn),
]

function drawnCard(emphasis: string, look: ReturnType<typeof looks>[number]) {
  const sample = partSamplesOf("card", look).find(
    (each) => each.hard === undefined && each.column === 0 && each.props["emphasis"] === emphasis,
  )!
  const { layers } = onSlide(doom, look.theme, look.format.size, [
    resolvedTree("Sample", sampleFrame(sample), { theme: look.theme, size: look.format.size }),
  ])
  const card = layers[0]!.children.at(-1)!
  const slide = rgb(look.theme.colors.background)
  return { color: painted(card.fills, slide), slide, runs: runsIn(card) }
}

describe("an emphasised card stands apart from the default card beside it", () => {
  it.each(looks())(
    "sets the emphasised card further from the default card than the default card sits from the slide, with readable words, in $id",
    (look) => {
      const plain = drawnCard("default", look)
      const marked = drawnCard("emphasised", look)
      const step = Math.max(6, apart(plain.color, plain.slide))
      expect(apart(marked.color, plain.color), `default card to slide is ${step.toFixed(1)}`).toBeGreaterThanOrEqual(
        step,
      )
      const faint = marked.runs.flatMap((run) => {
        const ratio = contrast(rgb(run.color), marked.color)
        return ratio >= 4.5 ? [] : [`"${run.text}" ${run.color} at ${ratio.toFixed(2)}`]
      })
      expect(marked.runs.length).toBeGreaterThan(0)
      expect(faint).toEqual([])
    },
  )
})
