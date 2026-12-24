import type * as doom from "@airdesign/doom"
import { quote } from "@airdesign/taste/words"

import type { Rect } from "./svg-paint.js"
import { colorOf, measure, referred, refuse, share, silent, type SvgSheet, type Tag } from "./svg-sheet.js"
import { hexOf, lengthOf, numbersOf } from "./svg-values.js"

export type Copy = {
  readonly color?: doom.Color
  readonly alpha: number
  readonly deviation: readonly [x: number, y: number]
  readonly dx: number
  readonly dy: number
}
export type Region = { readonly user: boolean; readonly box: Rect }
export type Filter = {
  readonly tag: Tag
  readonly copies: readonly Copy[]
  readonly onTop: boolean
  readonly region?: Region
}
type Flood = { readonly flood: doom.Color; readonly alpha: number }
type Made = Flood | readonly Copy[]

const allowed = "A filter holds one blur (feGaussianBlur) or a shadow under the shape (feDropShadow)."
const mostCopies = 16
const still = [0, 0] as const
const itself: Copy = { alpha: 1, deviation: still, dx: 0, dy: 0 }
const black = hexOf([0, 0, 0])
const isFlood = (made: Made): made is Flood => "flood" in made
const plain = ({ color, alpha, deviation, dx, dy }: Copy) =>
  color === undefined && alpha === 1 && dx === 0 && dy === 0 && deviation[0] === 0 && deviation[1] === 0

function deviationOf(sheet: SvgSheet, tag: Tag, otherwise: number): Copy["deviation"] {
  const values = numbersOf(tag.look.stdDeviation)
  const [x = otherwise, y = x] = values
  if (values.length > 2 || x < 0 || y < 0)
    return refuse(sheet.at, tag, "Give stdDeviation as one or two numbers of 0 or more.")
  return [x, y]
}

function floodOf(sheet: SvgSheet, tag: Tag): Flood {
  const ink = colorOf(sheet, tag, "flood-color", tag.look["flood-color"] ?? "black", tag.look.color)
  return { flood: ink.color, alpha: ink.alpha * share(sheet, tag, "flood-opacity") }
}

function tinted(sheet: SvgSheet, filter: Tag, tag: Tag, copy: Copy): Copy | undefined {
  const values = numbersOf(tag.look.values)
  if ((tag.look.type ?? "matrix") !== "matrix" || values.length !== 20) return undefined
  const rows = [0, 5, 10, 15].map((at) => values.slice(at, at + 5))
  const constant = rows.slice(0, 3).every((row) => row.slice(0, 4).every((value) => value === 0))
  const [r, g, b, a] = rows as [number[], number[], number[], number[]]
  if (!constant || a.some((value, at) => at !== 3 && value !== 0)) return undefined
  const space = tag.look["color-interpolation-filters"] ?? filter.look["color-interpolation-filters"]
  const kept = space === "sRGB"
  const channel = (row: number[]) => {
    const value = Math.min(1, Math.max(0, row[4]!))
    return String(
      Math.round((kept ? value : value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055) * 255),
    )
  }
  const { color } = colorOf(sheet, tag, "values", `rgb(${channel(r)} ${channel(g)} ${channel(b)})`)
  return { ...copy, color, alpha: copy.alpha * Math.min(1, Math.max(0, a[3]!)) }
}

function stepOf(sheet: SvgSheet, tag: Tag, step: Tag, input: (name: string | undefined) => Made): Made {
  const no = () => refuse(sheet.at, tag, `draw cannot hold ${quote(step.name)} used this way. ${allowed}`)
  const first = input(step.look.in)
  const [only, ...more] = isFlood(first) ? [] : first
  const single = more.length === 0 ? only : undefined
  const over = (above: Made, below: Made) => (isFlood(above) || isFlood(below) ? no() : [...below, ...above])
  switch (step.name) {
    case "feGaussianBlur":
      return single?.deviation.every((side) => side === 0)
        ? [{ ...single, deviation: deviationOf(sheet, step, 0) }]
        : no()
    case "feOffset":
      if (single === undefined) return no()
      return [{ ...single, dx: single.dx + measure(sheet, step, "dx"), dy: single.dy + measure(sheet, step, "dy") }]
    case "feDropShadow": {
      if (single === undefined) return no()
      const { flood, alpha } = floodOf(sheet, step)
      const [dx, dy] = [measure(sheet, step, "dx", 2), measure(sheet, step, "dy", 2)]
      return plain(single) ? [{ color: flood, alpha, deviation: deviationOf(sheet, step, 2), dx, dy }, single] : no()
    }
    case "feFlood":
      return floodOf(sheet, step)
    case "feComponentTransfer": {
      const [curve, ...others] = step.children.filter((child) => !silent.has(child.name))
      if (single === undefined || others.length > 0 || curve?.name !== "feFuncA" || curve.look.type !== "linear")
        return no()
      return measure(sheet, curve, "intercept") === 0
        ? [{ ...single, alpha: single.alpha * Math.min(1, measure(sheet, curve, "slope", 1)) }]
        : no()
    }
    case "feColorMatrix":
      return single === undefined ? no() : [tinted(sheet, tag, step, single) ?? no()]
    case "feComposite": {
      const second = input(step.look.in2)
      if ((step.look.operator ?? "over") === "over") return over(first, second)
      if (step.look.operator !== "in" || !isFlood(first) || isFlood(second) || second.length !== 1) return no()
      return [{ ...second[0]!, color: first.flood, alpha: second[0]!.alpha * first.alpha }]
    }
    case "feBlend":
      return (step.look.mode ?? "normal") === "normal" ? over(first, input(step.look.in2)) : no()
    case "feMerge":
      return step.children
        .filter((child) => child.name === "feMergeNode")
        .reduce<Made>((below, node) => over(input(node.look.in), below), [])
    default:
      return refuse(sheet.at, tag, `draw cannot hold ${quote(step.name)}. ${allowed}`)
  }
}

const pixels = (word: string) => (word.endsWith("%") ? undefined : lengthOf(word, 0, 0))
const calls = /([a-z-]+)\(((?:[^()]|\([^()]*\))*)\)/gi

function shadowOf(sheet: SvgSheet, tag: Tag, inside: string): Copy {
  const words = inside.match(/[^\s(]+(?:\([^)]*\))?/g) ?? []
  const lengths = words.map((word) => pixels(word))
  const [dx, dy, blur = 0, ...more] = lengths.filter((length) => length !== undefined)
  const inks = words.filter((_, i) => lengths[i] === undefined)
  if (dy === undefined || blur < 0 || more.length > 0 || inks.length > 1)
    return refuse(
      sheet.at,
      tag,
      `Write filter as drop-shadow(x y blur colour), not ${quote(`drop-shadow(${inside})`)}.`,
    )
  const { color, alpha } = colorOf(sheet, tag, "filter", inks[0] ?? "currentcolor", tag.look.color)
  return { color, alpha, deviation: [blur, blur], dx: dx!, dy }
}

function calledOf(sheet: SvgSheet, tag: Tag, raw: string): Filter {
  const no = () =>
    refuse(
      sheet.at,
      tag,
      `draw cannot hold filter ${quote(raw)}. Give one blur(4) or drop-shadow(0 4 8 black), or point filter at a <filter> in defs. ${allowed}`,
    )
  if (raw.replace(calls, "").trim() !== "") return no()
  let copy: Copy | undefined
  for (const [, name, inside] of raw.matchAll(calls)) {
    if (copy !== undefined) return no()
    if (name!.toLowerCase() === "drop-shadow") copy = shadowOf(sheet, tag, inside!)
    else if (name!.toLowerCase() === "blur") {
      const deviation = pixels(inside!.trim() || "0")
      if (deviation === undefined || deviation < 0)
        return refuse(sheet.at, tag, `Give filter as blur with one length of 0 or more, not ${quote(raw)}.`)
      copy = { ...itself, deviation: [deviation, deviation] }
    } else return no()
  }
  if (copy === undefined) return no()
  const shadow = copy.color !== undefined
  return { tag, copies: (shadow || !plain(copy)) && copy.alpha > 0 ? [copy] : [], onTop: shadow || plain(copy) }
}

function regionOf(sheet: SvgSheet, filter: Tag): Region {
  const user = filter.look.filterUnits === "userSpaceOnUse"
  const side = (field: string, otherwise: number, whole: number) =>
    measure(sheet, filter, field, otherwise * (user ? whole : 1), user ? whole : 1)
  const { w, h } = sheet.area
  const box = { x: side("x", -0.1, w), y: side("y", -0.1, h), w: side("width", 1.2, w), h: side("height", 1.2, h) }
  return { user, box }
}

export function filterOf(sheet: SvgSheet, tag: Tag): Filter | undefined {
  const raw = tag.look.filter
  if (raw === undefined || raw === "none") return undefined
  if (!/^\s*url\(/.test(raw)) return calledOf(sheet, tag, raw.trim())
  const filter = referred(sheet, tag, raw, ["filter"], "filter")
  if ((filter.look.primitiveUnits ?? "userSpaceOnUse") !== "userSpaceOnUse")
    return refuse(sheet.at, filter, "Leave out primitiveUnits and give stdDeviation, dx and dy in the drawing's units.")
  const steps = filter.children.filter((child) => !silent.has(child.name))
  const results = new Map<string, Made>([
    ["SourceGraphic", [itself]],
    ["SourceAlpha", [{ ...itself, color: black }]],
  ])
  let last: Made = [itself]
  for (const step of steps) {
    last = stepOf(sheet, filter, step, (name) => {
      if (name === undefined) return last
      return (
        results.get(name) ??
        refuse(sheet.at, filter, `${quote(step.name)} reads ${quote(name)}, which no step before it made.`)
      )
    })
    if (!isFlood(last) && last.length > mostCopies)
      return refuse(
        sheet.at,
        filter,
        `It lays ${String(last.length)} copies over each other, and a filter takes ${String(mostCopies)}. Merge fewer.`,
      )
    if (step.look.result !== undefined) results.set(step.look.result, last)
  }
  if (steps.length === 0 || isFlood(last) || last.length === 0)
    return refuse(sheet.at, filter, `It holds nothing draw can use. ${allowed}`)
  const onTop = plain(last.at(-1)!)
  const copies = (onTop ? last.slice(0, -1) : last).filter(({ alpha }) => alpha > 0)
  return { tag: filter, copies, onTop, region: regionOf(sheet, filter) }
}
