import type { Doom, Node, NodeId, Point, Props, Text, Write } from "../model/index.js"
import { childrenOf, deckOf, sameValue } from "../model/index.js"

const lengths: ReadonlySet<string> = new Set([
  ...["x", "y", "blur", "spread", "radius", "weight", "t", "r", "b", "l"],
  ...["gap", "rankGap", "px", "minW", "maxW", "minH", "maxH"],
])

const close = (one: number, other: number) =>
  Math.abs(one - other) <= Math.max(0.002, Math.min(0.02, Math.abs(one) * 0.01))

export function alike(one: unknown, other: unknown, length = false): boolean {
  if (typeof one === "number" && typeof other === "number") return one === other || (length && close(one, other))
  if (typeof one !== "object" || typeof other !== "object" || one === null || other === null) return one === other
  const [here, there] = [one, other] as readonly Readonly<Record<string, unknown>>[]
  const keys = new Set([...Object.keys(here!), ...Object.keys(there!)])
  return [...keys].every((key) => alike(here![key], there![key], lengths.has(key) || (length && Array.isArray(one))))
}

export const tidy = (value: number) => Math.round(value * 1_000) / 1_000

function longer<Value>(value: Value, by: number, named = lengths): Value {
  if (typeof value !== "object" || value === null) return value
  if (Array.isArray(value)) return value.map((each: unknown) => longer(each, by, named)) as Value
  return Object.fromEntries(
    Object.entries(value).map(([key, each]) => [
      key,
      typeof each === "number" && named.has(key) ? tidy(each * by) : longer<unknown>(each, by, named),
    ]),
  ) as Value
}

const sizeIn = (view: Doom, text: Text, { size }: Text["spans"][number] = { end: 0 }) =>
  size ?? deckOf(view).theme.textStyles[text.style].size

function sizedText(view: Doom, text: Text, by: number): Text {
  const { tracking } = deckOf(view).theme.textStyles[text.style]
  const spans = text.spans.length > 0 || text.chars === "" ? text.spans : [{ end: text.chars.length }]
  return {
    ...text,
    spans: spans.map((span) => ({
      ...span,
      size: tidy(sizeIn(view, text, span) * by),
      ...(span.tracking === undefined && tracking === 0 ? {} : { tracking: tidy((span.tracking ?? tracking) * by) }),
    })),
    paras: text.paras.map(({ spaceBefore, spaceAfter, ...para }) => ({
      ...para,
      ...(spaceBefore === undefined ? {} : { spaceBefore: tidy(spaceBefore * by) }),
      ...(spaceAfter === undefined ? {} : { spaceAfter: tidy(spaceAfter * by) }),
    })),
    ...(text.padding === undefined ? {} : { padding: longer(text.padding, by) }),
  }
}

export type Laying = { readonly by: number; readonly within: number; readonly place: (point: Point) => Point }

const travels = ["x", "y", "scroll"] as const
const grows = ["radius", "blur", "lift"] as const
type Motion = Props["motion"]
type Pose = NonNullable<Motion["moves"][number]["from"]>
type Growth = { readonly w: number; readonly h: number }

function sizedMotion(motion: Motion, { by, within }: Laying, { w, h }: Growth): Motion {
  const times = Object.entries({
    ...Object.fromEntries(travels.map((name) => [name, within])),
    ...Object.fromEntries(grows.map((name) => [name, by])),
    ...{ w, h },
  }) as [Extract<keyof Pose, (typeof travels)[number] | (typeof grows)[number] | "w" | "h">, number][]
  const sized = <Posed extends Pose>(pose: Posed): Posed => ({
    ...pose,
    ...Object.fromEntries(
      times.flatMap(([name, more]) => (pose[name] === undefined ? [] : [[name, tidy(pose[name] * more)]])),
    ),
  })
  return {
    ...motion,
    moves: motion.moves.map((move) => ({
      ...move,
      ...(move.from === undefined ? {} : { from: sized(move.from) }),
      ...(move.to === undefined ? {} : { to: sized(move.to) }),
      ...(move.steps === undefined ? {} : { steps: move.steps.map(sized) }),
    })),
  }
}

const ratio = (now: number, was: number) => (was === 0 ? 1 : now / was)

const roundedBy = (radius: Props["radius"], by: number): Props["radius"] =>
  typeof radius === "number" ? tidy(radius * by) : (radius.map((each) => tidy(each * by)) as never)

type Line = Extract<Props["geometry"], { readonly kind: "line" }>

type End = Line["start"]

function sizedLine(line: Line, { by, place }: Laying): Line {
  const free = [line.start, line.end].flatMap((end) => ("node" in end ? [] : [end]))
  const [left, top] = [
    Math.min(...(free.length === 0 ? [0] : free.map(({ x }) => x))),
    Math.min(...(free.length === 0 ? [0] : free.map(({ y }) => y))),
  ]
  const corner = place({ x: left, y: top })
  const across = (x: number) => tidy(corner.x + (x - left) * by)
  const down = (y: number) => tidy(corner.y + (y - top) * by)
  const placed = (end: End): End => ("node" in end ? end : { x: across(end.x), y: down(end.y) })
  return {
    ...longer(line, by),
    ...{ start: placed(line.start), end: placed(line.end) },
    ...(line.channels && {
      channels: line.channels.map(({ axis, at }) => ({ axis, at: axis === "x" ? across(at) : down(at) })),
    }),
  }
}

export function sizedLayer(view: Doom, node: Node, laying: Laying, over: Partial<Props["box"]> = {}): Node {
  const { by, place } = laying
  const { box, text, motion, effects, sizing, stroke, radius, layout, geometry, plot } = node as Partial<Props>
  const { x, y } = place(box ?? { x: 0, y: 0 })
  const next = box && { ...box, x: tidy(x), y: tidy(y), w: tidy(box.w * by), h: tidy(box.h * by), ...over }
  const shadows = typeof effects === "string" ? deckOf(view).theme.effectStyles[effects] : effects
  const grown = next && box ? { w: ratio(next.w, box.w), h: ratio(next.h, box.h) } : { w: by, h: by }
  const sized: Partial<Props> = {
    ...(next && { box: next }),
    ...(sizing && { sizing: longer(sizing, by) }),
    ...(stroke && { stroke: longer(stroke, by) }),
    ...(radius === undefined ? {} : { radius: roundedBy(radius, by) }),
    ...(layout && { layout: longer(layout, by) }),
    ...(plot?.offset && { plot: { ...plot, offset: longer(plot.offset, by) } }),
    ...(shadows && { effects: longer(shadows, by) }),
    ...(geometry?.kind === "line" ? { geometry: sizedLine(geometry, laying) } : {}),
    ...(text && { text: sizedText(view, text, by) }),
    ...(motion && { motion: sizedMotion(motion, laying, grown) }),
  }
  return { ...node, ...sized } as Node
}

export const within = (by: number): Laying => ({ by, within: by, place: ({ x, y }) => ({ x: x * by, y: y * by }) })

export function scaledWrites(view: Doom, id: NodeId, by: number): readonly Write[] {
  const written = (node: Node, laying: Laying): readonly Write[] => [
    ...Object.entries(sizedLayer(view, node, laying)).flatMap(([prop, value]) =>
      sameValue(value, node[prop as keyof Node]) ? [] : [{ node: node.id, prop: prop as Write["prop"], value }],
    ),
    ...childrenOf(view, node.id).flatMap((child) => written(child, within(by))),
  ]
  const top = view.nodes.get(id)
  return top === undefined ? [] : written(top, { by, within: 1, place: (point) => point })
}
