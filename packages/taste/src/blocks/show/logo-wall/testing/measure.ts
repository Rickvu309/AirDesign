import type { Layer } from "../../../../testing/layers.js"

const middle = ({ box }: Layer) => Math.round(box.y + box.h / 2)

const inReadingOrder = (a: Layer, b: Layer) => middle(a) - middle(b) || a.box.x - b.box.x

const marksOf = (layers: readonly Layer[]) =>
  layers.filter(({ name }) => /^Logo: .+ logo (mark|name)$/.test(name)).toSorted(inReadingOrder)

const tilesOf = (layers: readonly Layer[]) =>
  layers.filter(({ name }) => /^Logo: .+$/.test(name) && !/ logo( mark| name)?$/.test(name))

const neighbours = <T extends Layer>(found: readonly T[]) =>
  found.slice(1).flatMap((each, at) => {
    const before = found[at]!
    return Math.abs(each.box.y + each.box.h / 2 - (before.box.y + before.box.h / 2)) < 1
      ? [[before, each] as const]
      : []
  })

const mean = (values: readonly number[]) => values.reduce((sum, each) => sum + each, 0) / values.length

export const logoWall = {
  "logo-wall-items": (layers: readonly Layer[]) => [marksOf(layers).length],
  "logo-wall-fill": (layers: readonly Layer[]) => {
    const tiles = tilesOf(layers).toSorted(inReadingOrder)
    const pitches = neighbours(tiles).map(([a, b]) => b.box.x + b.box.w / 2 - (a.box.x + a.box.w / 2))
    const marks = marksOf(layers)
    return pitches.length === 0 ? [] : [(mean(marks.map(({ box }) => box.w)) / mean(pitches)) * 100]
  },
  "logo-wall-gutter-share": (layers: readonly Layer[]) => {
    const marks = marksOf(layers)
    const gaps = neighbours(marks).map(([a, b]) => b.box.x - (a.box.x + a.box.w))
    return gaps.length === 0 ? [] : [(mean(gaps) / mean(marks.map(({ box }) => box.w))) * 100]
  },
}
