import * as doom from "@airdesign/doom"
import { quote } from "@airdesign/taste/words"

import { faultWords } from "./svg-fault.js"
import type { Rect } from "./svg-paint.js"
import { fractionOf, inkOf, lengthOf, numbersOf, transformOf } from "./svg-values.js"

export type Tag = {
  readonly name: string
  readonly id: string | undefined
  readonly look: Readonly<Record<string, string>>
  readonly children: readonly Tag[]
}
export type Refusal = { readonly code: "field" | "limit"; readonly note: string; readonly field?: string }
export type Refuser = {
  readonly refuse: (code: Refusal["code"], note: string, field?: string) => never
  readonly slowest?: (part: string) => void
}
export type Page = { readonly w: number; readonly h: number }
type Sources = { readonly svg: string; readonly theme: doom.Theme; readonly size: Page; readonly fades: boolean }
export type SvgSheet = {
  readonly at: Refuser
  readonly root: Tag
  readonly view: Rect | undefined
  readonly area: Page
  readonly ids: ReadonlyMap<string, Tag>
  readonly theme: doom.Theme
  readonly fades: boolean
  readonly left: Map<string, Set<string>>
  drawn: number
  copied: number
  written: number
  work: number
  slowest: number
}
export const shapes = new Set(["path", "rect", "circle", "ellipse", "line", "polyline", "polygon"])
export const silent = new Set(["title", "desc", "metadata"])
export const defined = new Set(["defs", "symbol", "clipPath", "linearGradient", "radialGradient", "stop", "filter"])
const instead: Readonly<Record<string, string>> = {
  text: 'Take it out and add the words as a layer with insert({ kind: "text" }).',
  image: 'Take it out and place the picture with insert({ kind: "picture" }).',
  mask: "Use a clipPath with the outline you want to keep.",
  pattern: "Draw the mark once and repeat it with use, inside a clipPath.",
  style: "Put fill, stroke and the rest on each element or on its g.",
  marker: "Draw the arrowhead as a path.",
  svg: "Use a g with a transform in place of a nested svg.",
  "transform-origin": "Turn about a point with rotate(angle x y), and scale about one between two translates.",
}
const besides = "Draw it with path, rect, circle, ellipse, line, polyline, polygon, g or use."

const lostLetters = "its id is too long or holds control characters, so its name and its key in parts are cut"
const nameRoom = doom.limits.name - 8

function shortened(raw: string): string {
  const id = raw.replace(/[\p{Cc}\p{Cs}]+/gu, " ").trim()
  if (doom.bytesOf(id) <= nameRoom) return id
  let kept = ""
  let bytes = 0
  for (const letter of id) {
    bytes += doom.bytesOf(letter)
    if (bytes > nameRoom) break
    kept += letter
  }
  return `${kept.trimEnd()}…`
}

export const tagged = ({ name, id }: Tag) => (id === undefined ? `<${name}>` : `<${name} id=${quote(id)}>`)

export function refuse(at: Refuser, tag: Tag | undefined, note: string): never {
  return at.refuse("field", tag === undefined ? note : `${tagged(tag)}: ${note}`)
}

export function leave(sheet: SvgSheet, tag: Tag, note: string) {
  const held = sheet.left.get(note) ?? new Set<string>()
  sheet.left.set(note, held.add(tagged(tag)))
}

export const leftOf = ({ left }: SvgSheet) =>
  [...left].map(([note, tags]) => {
    const more = tags.size - 4
    return `${[...tags].slice(0, 4).join(", ")}${more > 0 ? ` and ${String(more)} more` : ""}: ${note}.`
  })

const longest = 4_096
const deepest = 256
const counted = (value: number) => value.toLocaleString("en-US")
const longestOutline = 100_000
const outlines = new Set(["d", "points"])

function withoutComments(text: string): string {
  const kept: string[] = []
  let at = 0
  for (;;) {
    const from = text.indexOf("<!--", at)
    const to = from < 0 ? -1 : text.indexOf("-->", from + 4)
    if (to < 0) return [...kept, text.slice(at)].join("").trim()
    kept.push(text.slice(at, from))
    at = to + 3
  }
}

function tagOf(at: Refuser, element: doom.MarkupElement, inFilter = false): Tag {
  const look: Record<string, string> = {}
  for (const [name, value] of element.attributes) look[name === "xlink:href" ? "href" : name] = value
  for (const rule of (look.style ?? "").split(";")) {
    const colon = rule.indexOf(":")
    if (colon > 0)
      look[rule.slice(0, colon).trim()] = rule
        .slice(colon + 1)
        .replace(/!important\s*$/, "")
        .trim()
  }
  const tag = {
    name: element.name,
    id: shortened(look.id ?? "") || undefined,
    look,
    children: [] as Tag[],
  }
  const { name } = tag
  if (!inFilter && !shapes.has(name) && !silent.has(name) && !defined.has(name) && !["g", "use", "svg"].includes(name))
    return refuse(at, tag, `draw cannot hold this element. ${instead[name === "tspan" ? "text" : name] ?? besides}`)
  for (const field of ["mask", "transform-origin", "marker-start", "marker-mid", "marker-end", "marker"])
    if (look[field] !== undefined && look[field] !== "none")
      return refuse(at, tag, `draw cannot hold ${field}. ${instead[field.replace(/-(?:start|mid|end)$/, "")]!}`)
  for (const [field, value] of element.attributes) {
    if (/^on/i.test(field))
      return refuse(at, tag, `draw cannot hold ${quote(field)}. Take it out: nothing in a drawing runs.`)
    const most = outlines.has(field) ? longestOutline : longest
    if (value.length > most && !silent.has(name))
      return at.refuse(
        "limit",
        `${field === "id" ? `<${name}>` : tagged(tag)}: ${quote(field)} has ${counted(value.length)} characters, and it takes ${counted(most)}. ${outlines.has(field) ? "Draw it with fewer points, or split it into shapes" : "Shorten it or take it out"}.`,
      )
  }
  if (!silent.has(name))
    for (const child of element.children) {
      if ("text" in child) continue
      const made = tagOf(at, child, inFilter || name === "filter")
      if (made.name === "svg") return refuse(at, made, instead.svg!)
      tag.children.push(made)
    }
  return tag
}

export function svgText(at: Refuser, svg: unknown): string {
  if (typeof svg !== "string" || !svg.includes("<"))
    return at.refuse("field", "Give svg as a string of SVG markup, such as <svg viewBox='0 0 1920 1080'>…</svg>.")
  const { svgBytes } = doom.limits
  if (svg.length > svgBytes)
    return at.refuse(
      "limit",
      `It is ${counted(svg.length)} characters, and one draw takes ${counted(svgBytes)}. Split the drawing into parts and draw each on its own.`,
    )
  return svg
}

export function readSvg(at: Refuser, { svg, theme, size, fades }: Sources): SvgSheet {
  const { svgElements } = doom.limits
  const text = withoutComments(svg)
  const markup = /^<(?:svg[\s>]|\?xml|!DOCTYPE)/.test(text) ? text : `<svg>${text}</svg>`
  let fault: doom.MarkupFault | undefined
  const root = doom.readMarkup(markup, { elements: svgElements, depth: deepest }, (found) => {
    fault = found
  })
  if (root === "size")
    return at.refuse(
      "limit",
      `One draw takes ${counted(svgElements)} elements, nested up to ${String(deepest)} deep. Split the drawing into parts and draw each on its own.`,
    )
  if (root === "type" || root.name !== "svg")
    return refuse(
      at,
      undefined,
      `${faultWords(fault)}Send well-formed SVG: close every tag, quote every attribute once, and write & as &amp;.`,
    )
  const tag = tagOf(at, root)
  const ids = new Map<string, Tag>()
  const index = (each: Tag) => {
    const id = each.look.id?.trim() ?? ""
    if (id !== "" && !ids.has(id)) ids.set(id, each)
    each.children.forEach(index)
  }
  index(tag)
  const view = viewOf(at, tag, size)
  const sheet: SvgSheet = {
    at,
    root: tag,
    view,
    area: view ?? size,
    ids,
    theme,
    fades,
    left: new Map(),
    drawn: 0,
    copied: 0,
    written: 0,
    work: 0,
    slowest: 0,
  }
  for (const [id, each] of ids) if (each.id !== id) leave(sheet, each, lostLetters)
  return sheet
}

export function viewOf(at: Refuser, tag: Tag, whole: Page): Rect | undefined {
  const { viewBox, width, height } = tag.look
  if (viewBox === undefined) {
    if (width === undefined || height === undefined) return undefined
    const [w, h] = [lengthOf(width, whole.w, 0), lengthOf(height, whole.h, 0)]
    return w !== undefined && h !== undefined && w > 0 && h > 0 ? { x: 0, y: 0, w, h } : undefined
  }
  const [x, y, w, h] = numbersOf(viewBox)
  if (h === undefined || !(w! > 0 && h > 0))
    return refuse(at, tag, "Give viewBox as x y width height, with a positive width and height.")
  return { x: x!, y: y!, w: w!, h }
}

export function measure(sheet: SvgSheet, tag: Tag, field: string, otherwise = 0, whole?: number): number {
  const { w, h } = sheet.area
  const side = /^(?:x|cx|fx|x\d|rx|width)$/.test(field)
    ? w
    : /^(?:y|cy|fy|y\d|ry|height)$/.test(field)
      ? h
      : Math.hypot(w, h) / Math.SQRT2
  const value = lengthOf(tag.look[field], whole ?? side, otherwise)
  return value ?? refuse(sheet.at, tag, `Give ${field} as a plain number.`)
}

export function share(sheet: SvgSheet, tag: Tag, field: string, raw = tag.look[field]) {
  return fractionOf(raw) ?? refuse(sheet.at, tag, `Give ${field} as a number from 0 to 1.`)
}

export const mostWork = 300_000_000

export function spend(sheet: SvgSheet, tag: Tag, work: number): void {
  sheet.work += work
  if (sheet.work > mostWork)
    sheet.at.refuse(
      "limit",
      `${tagged(tag)}: it has too many points or transforms, or its lines cross or run over each other too often. That is too many to clip or outline at once. Draw it with fewer lines or a thinner stroke, or split it into shapes.`,
    )
}

export function turned(sheet: SvgSheet, tag: Tag, field = "transform") {
  spend(sheet, tag, 200 * (tag.look[field]?.length ?? 0))
  return (
    transformOf(tag.look[field]) ??
    refuse(sheet.at, tag, `Write ${field} with matrix, translate, scale, rotate, skewX or skewY and plain numbers.`)
  )
}

export function referred(
  sheet: SvgSheet,
  tag: Tag,
  raw: string | undefined,
  kinds: readonly string[],
  field: string,
): Tag {
  const inner = /^url\(([^)]*)\)/.exec((raw ?? "").trim())?.[1] ?? raw ?? ""
  const link = inner.trim().replace(/^["']|["']$/g, "")
  const key = link.startsWith("#") ? link.slice(1) : undefined
  const found = key === undefined ? undefined : sheet.ids.get(key)
  if (found !== undefined && kinds.includes(found.name)) return found
  return refuse(
    sheet.at,
    tag,
    key === undefined
      ? `${field} must point at an id inside this svg, such as #part. Nothing outside it is read.`
      : `${field} points at ${quote(`#${key}`)}, and this svg has no ${kinds.slice(0, 2).join(" or ")} with that id. Each draw reads only its own svg, so repeat here what an earlier draw defined, inside defs.`,
  )
}
export function colorOf(sheet: SvgSheet, tag: Tag, field: string, raw: string, current = "black") {
  const value = raw.trim().toLowerCase() === "currentcolor" ? current : raw
  return (
    inkOf(value) ??
    refuse(
      sheet.at,
      tag,
      `${field} ${quote(value)} is not a colour draw knows. Use #rrggbb, rgb(), a CSS colour name or a theme colour such as accent1 or text-20.`,
    )
  )
}
