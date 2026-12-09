import { isText, type Layer } from "../layers.js"

type Slide = { readonly w: number; readonly h: number }

const capital = new Map([
  ["Geist", 742 / 1000],
  ["Inter", 1534 / 2048],
  ["Source Sans 3", 684 / 1000],
  ["IBM Plex Sans", 722 / 1000],
])

export const scale = (slide: Slide) => Math.min(1920 / slide.w, 1080 / slide.h)
export const boxOf = (layers: readonly Layer[], name: string) => layers.find((layer) => layer.name === name)?.box

export function nameInk(layers: readonly Layer[], name: string, slide: Slide) {
  const words = layers.filter(isText).find((layer) => layer.name === name || layer.name === `${name} words`)
  const ratio = words?.fontFamily === undefined ? undefined : capital.get(words.fontFamily)
  return words === undefined || ratio === undefined ? [] : [words.fontSize * ratio * scale(slide)]
}

export function gapDown(layers: readonly Layer[], upper: string, lower: string, slide: Slide) {
  const a = boxOf(layers, upper)
  const b = boxOf(layers, lower)
  return a === undefined || b === undefined ? [] : [(b.y - a.y - a.h) * scale(slide)]
}

export function gapAcross(layers: readonly Layer[], left: string, right: string, slide: Slide) {
  const a = boxOf(layers, left)
  const b = boxOf(layers, right)
  return a === undefined || b === undefined ? [] : [(b.x - a.x - a.w) * scale(slide)]
}

export function insetOf(layers: readonly Layer[], outer: string, inner: string, slide: Slide) {
  const a = boxOf(layers, outer)
  const b = boxOf(layers, inner)
  return a === undefined || b === undefined ? [] : [(b.x - a.x) * scale(slide)]
}
