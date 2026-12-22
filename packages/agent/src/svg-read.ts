import { quote } from "@airdesign/taste"
import { limits } from "@airdesign/doom"

export type Element = {
  readonly name: string
  readonly attrs: Readonly<Record<string, string>>
  readonly children: readonly (Element | string)[]
}
export type Matrix = readonly [number, number, number, number, number, number]
export type Point = { readonly x: number; readonly y: number }
export type Style = Readonly<Record<string, string>>

export const svgLimits = { chars: limits.svgBytes, elements: limits.svgElements } as const

const entities: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" }

const decoded = (text: string) =>
  text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (whole, code: string) => {
    if (code.startsWith("#x")) return String.fromCodePoint(Number.parseInt(code.slice(2), 16))
    if (code.startsWith("#")) return String.fromCodePoint(Number.parseInt(code.slice(1), 10))
    return entities[code] ?? whole
  })

const local = (name: string) => name.slice(name.indexOf(":") + 1)

const spaces = new Set([" ", "\t", "\n", "\r"])
const startsName = (char: string | undefined) => char !== undefined && /[A-Za-z_]/.test(char)
const inName = (char: string | undefined) => char !== undefined && /[\w:.-]/.test(char)

type Tag = {
  readonly closing: boolean
  readonly name: string
  readonly attrs: Record<string, string>
  readonly selfClosing: boolean
  readonly end: number
}

function tagAt(text: string, from: number): Tag | undefined {
  let at = from + 1
  const skipSpaces = () => {
    while (spaces.has(text[at] ?? "")) at += 1
  }
  const nameHere = () => {
    const start = at
    if (!startsName(text[at])) return undefined
    while (inName(text[at])) at += 1
    return text.slice(start, at)
  }
  skipSpaces()
  const closing = text[at] === "/"
  if (closing) {
    at += 1
    skipSpaces()
  }
  const name = nameHere()
  if (name === undefined) return undefined
  const attrs: Record<string, string> = {}
  for (;;) {
    const before = at
    skipSpaces()
    if (text[at] === ">") return { closing, name, attrs, selfClosing: false, end: at + 1 }
    if (text.startsWith("/>", at)) return { closing, name, attrs, selfClosing: true, end: at + 2 }
    if (at === before || closing) return undefined
    const key = nameHere()
    if (key === undefined) return undefined
    skipSpaces()
    if (text[at] !== "=") return undefined
    at += 1
    skipSpaces()
    const quote = text[at]
    if (quote !== '"' && quote !== "'") return undefined
    const close = text.indexOf(quote, at + 1)
    if (close === -1) return undefined
    attrs[key] = decoded(text.slice(at + 1, close))
    at = close + 1
  }
}

export function parseSvg(text: string): Element | string {
  if (text.length > svgLimits.chars) return `Keep the SVG under ${String(svgLimits.chars)} characters.`
  type Open = { name: string; attrs: Record<string, string>; children: (Element | string)[] }
  const top: Open = { name: "", attrs: {}, children: [] }
  const stack: Open[] = [top]
  let count = 0
  let at = 0
  while (at < text.length) {
    const next = text.indexOf("<", at)
    const chunk = text.slice(at, next === -1 ? text.length : next)
    if (chunk.trim() !== "" || (chunk !== "" && stack.length > 1)) stack.at(-1)!.children.push(decoded(chunk))
    if (next === -1) break
    at = next
    const skips: readonly [string, string][] = [
      ["<!--", "-->"],
      ["<?", "?>"],
      ["<!DOCTYPE", ">"],
      ["<!doctype", ">"],
    ]
    const skip = skips.find(([open]) => text.startsWith(open, at))
    if (skip !== undefined) {
      const end = text.indexOf(skip[1], at + skip[0].length)
      if (end === -1) return "Close each comment and declaration in the SVG."
      at = end + skip[1].length
      continue
    }
    if (text.startsWith("<![CDATA[", at)) {
      const end = text.indexOf("]]>", at)
      if (end === -1) return "Close each CDATA section in the SVG."
      stack.at(-1)!.children.push(text.slice(at + 9, end))
      at = end + 3
      continue
    }
    const tag = tagAt(text, at)
    if (tag === undefined) return `The SVG has a malformed tag near character ${String(at)}.`
    at = tag.end
    const name = local(tag.name)
    if (tag.closing) {
      const open = stack.pop()
      if (open === undefined || open === top || open.name !== name)
        return `The SVG closes ${quote(`</${name}>`)} where ${open?.name ? quote(`<${open.name}>`) : "no element"} is open.`
      continue
    }
    if ((count += 1) > svgLimits.elements) return `Keep the SVG to ${String(svgLimits.elements)} elements.`
    const element: Open = { name, attrs: tag.attrs, children: [] }
    stack.at(-1)!.children.push(element)
    if (!tag.selfClosing) stack.push(element)
  }
  if (stack.length > 1) return `Close ${quote(`<${stack.at(-1)!.name}>`)} in the SVG.`
  const root = top.children.find((child): child is Element => typeof child !== "string")
  if (root?.name !== "svg") return "Give one <svg> element as the document root."
  return root
}

export const identity: Matrix = [1, 0, 0, 1, 0, 0]

export const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1],
  m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3],
  m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4],
  m[1] * n[4] + m[3] * n[5] + m[5],
]

export const applied = (m: Matrix, p: Point): Point => ({
  x: m[0] * p.x + m[2] * p.y + m[4],
  y: m[1] * p.x + m[3] * p.y + m[5],
})

export const numbersIn = (text: string) =>
  [...text.matchAll(/[-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?/g)].map((m) => Number(m[0]))

export function transformOf(text: string | undefined): Matrix | undefined {
  if (text === undefined || text.trim() === "") return identity
  let matrix = identity
  const step = /[\s,]*([a-zA-Z]+)\s*\(([^)]*)\)/y
  let at = 0
  for (let match = step.exec(text); match !== null; match = step.exec(text)) {
    at = step.lastIndex
    const kind = match[1]!
    const v = numbersIn(match[2]!)
    const rad = ((v[0] ?? 0) * Math.PI) / 180
    const next: Matrix | undefined =
      kind === "matrix" && v.length === 6
        ? (v as unknown as Matrix)
        : kind === "translate" && (v.length === 1 || v.length === 2)
          ? [1, 0, 0, 1, v[0]!, v[1] ?? 0]
          : kind === "scale" && (v.length === 1 || v.length === 2)
            ? [v[0]!, 0, 0, v[1] ?? v[0]!, 0, 0]
            : kind === "rotate" && (v.length === 1 || v.length === 3)
              ? multiply(
                  multiply(
                    [1, 0, 0, 1, v[1] ?? 0, v[2] ?? 0],
                    [Math.cos(rad), Math.sin(rad), -Math.sin(rad), Math.cos(rad), 0, 0],
                  ),
                  [1, 0, 0, 1, -(v[1] ?? 0), -(v[2] ?? 0)],
                )
              : kind === "skewX" && v.length === 1
                ? [1, 0, Math.tan(rad), 1, 0, 0]
                : kind === "skewY" && v.length === 1
                  ? [1, Math.tan(rad), 0, 1, 0, 0]
                  : undefined
    matrix = next === undefined ? [Number.NaN, 0, 0, 0, 0, 0] : multiply(matrix, next)
  }
  return text.slice(at).replaceAll(",", " ").trim() === "" && matrix.every(Number.isFinite) ? matrix : undefined
}

const inherited = new Set([
  "fill",
  "fill-opacity",
  "fill-rule",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-dasharray",
  "stroke-dashoffset",
  "stroke-linecap",
  "stroke-linejoin",
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "text-anchor",
  "letter-spacing",
  "dominant-baseline",
  "text-decoration",
  "visibility",
  "color",
])

export const initialStyle: Style = { fill: "black", stroke: "none", "stroke-width": "1", "font-size": "16" }

export function declarations(text: string | undefined): Record<string, string> {
  const out: Record<string, string> = {}
  for (const part of (text ?? "").split(";")) {
    const colon = part.indexOf(":")
    if (colon === -1) continue
    const key = part.slice(0, colon).trim().toLowerCase()
    const value = part
      .slice(colon + 1)
      .replace(/!important/i, "")
      .trim()
    if (key !== "" && value !== "") out[key] = value
  }
  return out
}

const presentation = new Set([
  ...inherited,
  "opacity",
  "clip-path",
  "mask",
  "filter",
  "display",
  "stop-color",
  "stop-opacity",
])

export function styleOf(element: Element, parent: Style, sheet: Style = {}): Style {
  const own: Record<string, string> = {}
  for (const [key, value] of Object.entries(element.attrs)) if (presentation.has(key)) own[key] = value.trim()
  Object.assign(own, sheet, declarations(element.attrs.style))
  const out: Record<string, string> = {}
  for (const [key, value] of Object.entries(parent)) if (inherited.has(key)) out[key] = value
  for (const [key, value] of Object.entries(own)) {
    if (value === "inherit") continue
    out[key] = value
  }
  return out
}

export function lengthOf(raw: string | undefined, whole = 0, fontSize = 16): number | undefined {
  if (raw === undefined) return undefined
  const match = /^([-+]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?)\s*(px|pt|%|em|rem)?$/.exec(raw.trim())
  if (match === null) return undefined
  const value = Number(match[1])
  const unit = match[2]
  if (unit === "%") return (value / 100) * whole
  if (unit === "pt") return (value * 4) / 3
  if (unit === "em" || unit === "rem") return value * fontSize
  return value
}

export const textOf = (element: Element): string =>
  element.children.map((child) => (typeof child === "string" ? child : textOf(child))).join("")
