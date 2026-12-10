import * as doom from "@airdesign/doom"
import fc from "fast-check"

import { block, BlockPropertyError, blockOf, blocks, formats, styles } from "../index.js"

export { numbersApart, printedNumber, totalsApart } from "./printed-numbers.js"

export type Mark = {
  readonly frame: string
  readonly scale: string
  readonly span: number
  readonly axis: "x" | "y"
  readonly name: string
  readonly length: number
  readonly from: number
  readonly floor: number
  readonly printed: string | undefined
}

export type Anchor = { readonly name: string; readonly printed: string; readonly x: number; readonly y: number }

export type Drawing = {
  readonly size: { readonly w: number; readonly h: number }
  readonly marks: readonly Mark[]
  readonly texts: ReadonlyMap<string, readonly string[]>
  readonly anchors: readonly Anchor[]
}

const measure = doom.measureWith({})
const house = styles.find(({ id }) => id === "house")!.theme
const { size } = formats[0]!

type Interval = readonly [number, number]
const intervalOf = (value: unknown) => (Array.isArray(value) ? (value as unknown as Interval) : undefined)
const keyOf = (name: string) => (name.includes(": ") ? name.slice(name.indexOf(": ") + 2) : "")
const named = (node: doom.Node) => doom.propOf(node, "name") ?? ""

function lengthAxis(plot: doom.Props["plot"], thick: { readonly x: boolean; readonly y: boolean }) {
  const x = intervalOf(plot.x)
  const y = intervalOf(plot.y)
  if (x !== undefined && y !== undefined) {
    if (thick.x === thick.y) return undefined
    return thick.x ? { axis: "y" as const, span: y } : { axis: "x" as const, span: x }
  }
  if (x !== undefined) return { axis: "x" as const, span: x }
  if (y !== undefined) return { axis: "y" as const, span: y }
  return undefined
}

const steady = (spans: readonly (Interval | undefined)[]) => {
  const widths = spans.map((span) => (span === undefined ? Number.NaN : Math.abs(span[1] - span[0])))
  return widths.length > 1 && widths.every((width) => Math.abs(width - widths[0]!) < 1e-9)
}

export function drawingOf(name: string, props: object, room: { readonly w?: number } = {}): Drawing | undefined {
  let tree: doom.TreeNode
  try {
    tree = block(name, props, { theme: house, size, room })
  } catch (error) {
    if (error instanceof BlockPropertyError) return undefined
    throw error
  }
  const grown = doom.doomFromTree({ theme: house, size, slides: [{ children: [tree] }] })
  const fold = grown.doom
  const boxes = doom.solveLayout(fold, grown.slides[0]!, measure)
  const texts = new Map<string, string[]>()
  for (const node of fold.nodes.values()) {
    const text = doom.propOf(node, "text")
    if (text !== undefined) texts.set(named(node), [...(texts.get(named(node)) ?? []), text.chars])
  }
  const worded = (node: doom.Node) =>
    [node, ...doom.descendantsOf(fold, node.id)].some((inner) => doom.propOf(inner, "text") !== undefined)
  const marks: Mark[] = []
  const anchors: Anchor[] = []
  for (const frame of fold.nodes.values()) {
    const layout = doom.propOf(frame, "layout")
    const frameBox = boxes.get(frame.id)
    if (layout?.mode !== "plot" || frameBox === undefined) continue
    const children = doom.childrenOf(fold, frame.id)
    const drawn = children.filter((child) => doom.propOf(child, "plot") !== undefined && !worded(child))
    const plots = drawn.map((child) => doom.propOf(child, "plot")!)
    const both = plots.filter((plot) => intervalOf(plot.x) !== undefined && intervalOf(plot.y) !== undefined)
    const thick = {
      x: steady(both.map((plot) => intervalOf(plot.x))),
      y: steady(both.map((plot) => intervalOf(plot.y))),
    }
    const values = children.filter((child) => named(child) === "Value")
    for (const child of children) {
      const plot = doom.propOf(child, "plot")
      const chars = [child, ...doom.descendantsOf(fold, child.id)].flatMap((inner) => {
        const text = doom.propOf(inner, "text")
        return text === undefined ? [] : [text.chars]
      })
      if (typeof plot?.x === "number" && typeof plot.y === "number" && chars.length === 1)
        anchors.push({ name: named(child), printed: chars[0]!, x: plot.x, y: plot.y })
    }
    for (const child of drawn) {
      const span = lengthAxis(doom.propOf(child, "plot")!, thick)
      const scale = span === undefined ? undefined : layout[span.axis]
      const box = boxes.get(child.id)
      if (span === undefined || scale?.kind !== "linear" || box === undefined) continue
      const key = keyOf(named(child))
      const own = texts.get(`Value: ${key}`)
      const inFrame = children.filter((other) => named(other) === `Value: ${key}`)
      const printed =
        key === ""
          ? drawn.length === 1 && values.length === 1
            ? doom.propOf(values[0]!, "text")?.chars
            : undefined
          : own?.length === 1
            ? own[0]
            : inFrame.length === 1
              ? doom.propOf(inFrame[0]!, "text")?.chars
              : undefined
      marks.push({
        frame: frame.id,
        scale: `${span.axis} ${String(scale.min)} ${String(scale.max)} ${String(span.axis === "x" ? frameBox.w : frameBox.h)}`,
        axis: span.axis,
        span: Math.abs(span.span[1] - span.span[0]),
        name: named(child),
        length: span.axis === "x" ? box.w : box.h,
        from: Math.min(...span.span),
        floor: scale.min,
        printed,
      })
    }
  }
  const root = boxes.get(doom.childrenOf(fold, grown.slides[0]!)[0]!.id)!
  return { size: { w: Math.round(root.w), h: Math.round(root.h) }, marks, texts, anchors }
}

export const kitBlocks = () => blocks().map(({ name }) => name)

export function defaultPropSets(name: string): readonly Readonly<Record<string, unknown>>[] {
  const listed = blockOf(name)!
  return [{}, ...listed.variantMinimums.map(({ props }) => props as Record<string, unknown>)].map((given) =>
    filled(given, name),
  )
}

type Slot = readonly (string | number)[]

const filled = (props: Record<string, unknown>, name: string): Record<string, unknown> => {
  const listed = blockOf(name)!
  return {
    ...Object.fromEntries(Object.entries(listed.props).map(([key, { default: value }]) => [key, value])),
    ...props,
  }
}

function slotsOf(value: unknown, path: Slot = [], inData = false): readonly Slot[] {
  if (typeof value === "number") return inData && Number.isFinite(value) && value !== 0 ? [path] : []
  if (Array.isArray(value)) return value.flatMap((item, at) => slotsOf(item, [...path, at], true))
  if (typeof value === "object" && value !== null)
    return Object.entries(value).flatMap(([key, item]) => slotsOf(item, [...path, key], inData))
  return []
}

function setAt(value: unknown, path: Slot, next: number): unknown {
  if (path.length === 0) return next
  const [head, ...rest] = path
  if (Array.isArray(value)) return value.map((item, at) => (at === head ? setAt(item, rest, next) : item))
  const record = value as Record<string, unknown>
  return { ...record, [head!]: setAt(record[head!], rest, next) }
}

const rescaled = (old: number, factor: number) => {
  const decimals = Number.isInteger(old) ? 0 : 2
  const next = Number((old * factor).toFixed(decimals))
  return next === 0 ? old : next
}

export type Case = { readonly block: string; readonly props: object; readonly width?: number }

export function caseOf(names: readonly string[]): fc.Arbitrary<Case> {
  return fc
    .constantFrom(...names)
    .chain((name) => fc.constantFrom(...defaultPropSets(name)).map((base) => ({ name, base })))
    .chain(({ name, base }) => {
      const slots = slotsOf(base)
      const factor = fc.oneof(
        { weight: 3, arbitrary: fc.constant(1) },
        { weight: 3, arbitrary: fc.double({ min: 0.5, max: 2, noNaN: true }) },
        { weight: 1, arbitrary: fc.double({ min: 0.05, max: 40, noNaN: true }) },
      )
      const largest = Math.max(1e-9, ...slots.map((slot) => Math.abs(slotsValue(base, slot))))
      const magnitude = fc.oneof(
        fc.constant(1),
        fc.double({ min: -2, max: 7, noNaN: true }).map((power) => 10 ** power),
        fc
          .tuple(fc.integer({ min: 1, max: 3 }), fc.double({ min: -0.7, max: 0.3, noNaN: true }))
          .map(([step, near]) => 10 ** (3 * step + near) / largest),
      )
      return fc
        .tuple(
          magnitude,
          fc.array(factor, { minLength: slots.length, maxLength: slots.length }),
          fc.option(fc.double({ min: 1, max: 1.6, noNaN: true }), { nil: undefined }),
        )
        .map(([times, factors, wider]) => ({
          block: name,
          ...(wider === undefined ? {} : { width: Math.round(least(name) * wider) }),
          props: slots.reduce<unknown>(
            (props, slot, at) => setAt(props, slot, rescaled(slotsValue(base, slot), factors[at]! * times)),
            base,
          ) as object,
        }))
    })
}

const least = (name: string) => {
  const { w } = blockOf(name)!.minimum
  return typeof w === "number" ? w : 600
}

const slotsValue = (value: unknown, path: Slot): number =>
  path.reduce<unknown>((at, key) => (at as Record<string | number, unknown>)[key], value) as number
