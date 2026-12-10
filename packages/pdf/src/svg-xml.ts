import type { SvgArt, SvgNode } from "./svg-art.js"

export type ParsedSvg = {
  readonly art: SvgArt
  readonly width: number
  readonly height: number
  readonly uncovered: readonly string[]
}

const uncoveredTags = new Set([
  "text",
  "image",
  "filter",
  "pattern",
  "foreignObject",
  "style",
  "symbol",
  "marker",
  "switch",
])

const entities: Readonly<Record<string, string>> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" }

const decoded = (text: string) =>
  text.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (whole, name: string) => {
    if (name.startsWith("#x") || name.startsWith("#X")) return String.fromCodePoint(Number.parseInt(name.slice(2), 16))
    if (name.startsWith("#")) return String.fromCodePoint(Number(name.slice(1)))
    return entities[name] ?? whole
  })

const camel = (name: string) =>
  name.replace(/^[\w-]+:(?=href$)/, "").replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())

function attributesOf(text: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [, name, double, single] of text.matchAll(/(?<![\w:.-])([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
    const value = decoded(double ?? single ?? "")
    if (name === "style")
      for (const rule of value.split(";")) {
        const at = rule.indexOf(":")
        if (at > 0) out[camel(rule.slice(0, at).trim())] = rule.slice(at + 1).trim()
      }
    else if (name !== undefined && !(camel(name) in out)) out[camel(name)] = value
  }
  return out
}

function tree(text: string): SvgNode | undefined {
  const root: [string, Record<string, string>, SvgNode[]] = ["#root", {}, []]
  const stack = [root]
  const tag =
    /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<![^>]*>|<\?[\s\S]*?\?>|<\/([\w:.-]+)\s*>|<([\w:.-]+)(?![\w:.-])((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g
  for (const [, closing, opening, attributes, empty] of text.matchAll(tag)) {
    if (closing !== undefined) {
      if (stack.length > 1) stack.pop()
      continue
    }
    if (opening === undefined) continue
    const element: [string, Record<string, string>, SvgNode[]] = [
      opening.replace(/^svg:/, ""),
      attributesOf(attributes ?? ""),
      [],
    ]
    stack.at(-1)![2].push(element)
    if (empty !== "/") stack.push(element)
  }
  const found = root[2][0]
  return found?.[0] === "svg" ? found : undefined
}

const length = (value: string | undefined) => {
  if (value === undefined || value.endsWith("%")) return undefined
  const number = Number.parseFloat(value)
  return Number.isFinite(number) && number > 0 ? number : undefined
}

function uncoveredIn(node: SvgNode, found: Set<string>): void {
  const [tag, attributes, children] = node
  if (uncoveredTags.has(tag)) found.add(tag)
  if (attributes["filter"] !== undefined && attributes["filter"] !== "none") found.add("filter")
  for (const child of children ?? []) uncoveredIn(child, found)
}

export function parseSvg(bytes: Uint8Array): ParsedSvg | undefined {
  const text = new TextDecoder().decode(bytes)
  if (!/^\s*(?:<\?xml|<!--|<!DOCTYPE|<svg)/i.test(text.replace(/^﻿/, ""))) return undefined
  const svg = tree(text)
  if (svg === undefined) return undefined
  const attributes = svg[1] as Readonly<Record<string, string>>
  const box = (attributes["viewBox"] ?? "").split(/[\s,]+/).map(Number)
  const width = length(attributes["width"])
  const height = length(attributes["height"])
  const viewBox =
    box.length === 4 && box.every(Number.isFinite) && box[2]! > 0 && box[3]! > 0
      ? box.join(" ")
      : `0 0 ${String(width ?? 300)} ${String(height ?? 150)}`
  const [, , vw = 300, vh = 150] = viewBox.split(" ").map(Number)
  const found = new Set<string>()
  uncoveredIn(svg, found)
  return {
    art: {
      viewBox,
      nodes: svg[2] ?? [],
      root: attributes,
      ...(attributes["preserveAspectRatio"]?.startsWith("none") ? { stretch: true } : {}),
    },
    width: width ?? (height === undefined ? vw : (height * vw) / vh),
    height: height ?? (width === undefined ? vh : (width * vh) / vw),
    uncovered: [...found].sort(),
  }
}
