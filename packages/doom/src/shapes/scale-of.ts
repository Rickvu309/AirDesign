import type { Doom, FilmShape, Node, Props } from "../model/index.js"
import { alike } from "./sized-layer.js"
import { childrenOf, deckOf, propOf } from "../model/index.js"

export type Line = Extract<Props["geometry"], { readonly kind: "line" }>
type Pair = readonly [was: number, now: number]
type Views = { readonly fold: Doom; readonly edited: Doom; readonly shape: FilmShape }

const rounded = (scale: number) => Math.round(scale * 1_000_000) / 1_000_000

function textSize(view: Doom, node: Node | undefined): number | undefined {
  const text = propOf(node, "text")
  return text === undefined || text.chars === ""
    ? undefined
    : (text.spans[0]?.size ?? deckOf(view).theme.textStyles[text.style].size)
}

function lengthsOf(view: Doom, node: Node | undefined, inside: boolean): readonly (number | undefined)[] {
  const [box, line] = [propOf(node, "box"), propOf(node, "geometry")]
  const round = propOf(node, "radius")
  const ends = line?.kind === "line" ? [line.start, line.end].map((end) => ("node" in end ? undefined : end)) : []
  const [start, end] = ends
  return [
    ...(box ? [box.w, box.h, ...(inside ? [box.x, box.y] : [])] : [undefined, undefined]),
    textSize(view, node),
    propOf(node, "stroke")?.weight,
    typeof round === "number" ? round : round?.[0],
    ...(start && end ? [end.x - start.x, end.y - start.y] : []),
    ...(inside ? ends.flatMap((each) => [each?.x, each?.y]) : []),
  ]
}

function scaledOnly(view: Doom, node: Node | undefined): readonly number[] {
  const effects = propOf(node, "effects")
  const shadows = typeof effects === "string" ? deckOf(view).theme.effectStyles[effects] : effects
  return [
    propOf(node, "stroke")?.weight ?? 0,
    ...(shadows ?? []).flatMap((each) => ("blur" in each ? [each.blur] : [])),
  ]
}

const fits = ([was, now]: Pair, scale: number) => Math.abs(was * scale - now) < 0.02
const largest = 24

export function scaleOf({ fold, edited, shape }: Views, node: Node, by: number): number {
  const [size, next] = [fold, edited].map((view) => textSize(view, view.nodes.get(node.id)))
  if (size !== undefined && next !== undefined) return fits([size, next], by) ? by : rounded(next / size)
  const [thick, thin] = [fold, edited].map((view) => scaledOnly(view, view.nodes.get(node.id)))
  const bound = thick!.flatMap((was, at): Pair[] => (was > 0 && thin![at] !== undefined ? [[was, thin![at]]] : []))
  const holds = (scale: number) => bound.every(([was, now]) => alike(was * scale, now, true))
  const pairs = [node, ...childrenOf(fold, node.id)].flatMap(({ id }): readonly Pair[] => {
    const [was, now] = [fold, edited].map((view) => lengthsOf(view, view.nodes.get(id), id !== node.id))
    return was!.flatMap((each, at): Pair[] => {
      const next = now![at]
      return each === undefined || next === undefined || each === 0 ? [] : [[each, next]]
    })
  })
  const found = [...pairs, ...bound]
    .filter(([was, now]) => Math.abs(was) >= 1 && now / was > 0)
    .toSorted(([one], [other]) => Math.abs(other) - Math.abs(one))
    .map(([was, now]) => rounded(now / was))
  const held = propOf(node, "motion")?.shapes?.[shape]?.scale
  const score = (scale: number) => pairs.filter((pair) => fits(pair, scale)).length
  const usual = [by, ...(held === undefined ? [] : [held])].filter(holds)
  const others = [...new Set(found)]
    .filter(holds)
    .slice(0, largest)
    .filter((scale) => usual.length === 0 || score(scale) > pairs.length / 2)
  const [first = { scale: by }] = [...usual, ...others]
    .map((scale, at) => ({ scale, at, fit: score(scale) }))
    .toSorted((one, other) => other.fit - one.fit || one.at - other.at)
  return first.scale
}
