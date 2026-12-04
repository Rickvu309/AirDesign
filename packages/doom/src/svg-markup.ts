export type MarkupElement = {
  readonly name: string
  readonly attributes: readonly (readonly [string, string])[]
  readonly children: MarkupNode[]
}

export type MarkupNode = MarkupElement | { readonly text: string }

export type MarkupBounds = { readonly elements: number; readonly depth: number }

export type MarkupRefusal = "type" | "size"

const nameStart = /[A-Za-z_]/
const namePart = /[A-Za-z0-9_.:-]/
const space = /[ \t\r\n]/
const declaredOnly = /^<!DOCTYPE[ \t\r\n]+[A-Za-z_][^<>[\]]*>/

const named: Readonly<Record<string, string>> = { lt: "<", gt: ">", amp: "&", quot: '"', apos: "'" }

function decoded(raw: string): string | null {
  if (raw.includes("<")) return null
  let out = ""
  let at = 0
  while (at < raw.length) {
    const amp = raw.indexOf("&", at)
    if (amp < 0) return out + raw.slice(at)
    const end = raw.indexOf(";", amp)
    if (end < 0) return null
    const entity = raw.slice(amp + 1, end)
    const code = /^#x[0-9a-fA-F]{1,6}$/.test(entity)
      ? Number.parseInt(entity.slice(2), 16)
      : /^#[0-9]{1,7}$/.test(entity)
        ? Number.parseInt(entity.slice(1), 10)
        : undefined
    const letter =
      code === undefined ? named[entity] : code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : undefined
    if (letter === undefined) return null
    out += raw.slice(at, amp) + letter
    at = end + 1
  }
  return out
}

class Reader {
  at = 0
  readonly text: string

  constructor(text: string) {
    this.text = text
  }

  starts(token: string): boolean {
    return this.text.startsWith(token, this.at)
  }

  skipSpace(): void {
    while (this.at < this.text.length && space.test(this.text[this.at]!)) this.at += 1
  }

  through(token: string): string | null {
    const end = this.text.indexOf(token, this.at)
    if (end < 0) return null
    const inside = this.text.slice(this.at, end)
    this.at = end + token.length
    return inside
  }

  name(): string | null {
    const from = this.at
    if (!nameStart.test(this.text[this.at] ?? "")) return null
    while (this.at < this.text.length && namePart.test(this.text[this.at]!)) this.at += 1
    return this.text.slice(from, this.at)
  }
}

function skipMisc(reader: Reader): boolean {
  for (;;) {
    reader.skipSpace()
    if (reader.starts("<!--")) {
      reader.at += 4
      const comment = reader.through("-->")
      if (comment === null || comment.includes("--")) return false
    } else return true
  }
}

function prolog(reader: Reader): boolean {
  if (reader.starts("﻿")) reader.at += 1
  if (reader.starts("<?xml") && space.test(reader.text[reader.at + 5] ?? "")) {
    if (reader.through("?>") === null) return false
  }
  if (!skipMisc(reader)) return false
  if (reader.starts("<!DOCTYPE")) {
    const found = declaredOnly.exec(reader.text.slice(reader.at, reader.at + 1024))
    if (found === null) return false
    reader.at += found[0].length
    if (!skipMisc(reader)) return false
  }
  return true
}

function startTag(reader: Reader): { element: MarkupElement; closed: boolean } | null {
  const name = reader.name()
  if (name === null) return null
  const attributes: (readonly [string, string])[] = []
  const seen = new Set<string>()
  for (;;) {
    const before = reader.at
    reader.skipSpace()
    if (reader.starts("/>")) {
      reader.at += 2
      return { element: { name, attributes, children: [] }, closed: true }
    }
    if (reader.starts(">")) {
      reader.at += 1
      return { element: { name, attributes, children: [] }, closed: false }
    }
    if (reader.at === before) return null
    const attribute = reader.name()
    if (attribute === null || seen.has(attribute)) return null
    seen.add(attribute)
    reader.skipSpace()
    if (!reader.starts("=")) return null
    reader.at += 1
    reader.skipSpace()
    const quote = reader.text[reader.at]
    if (quote !== '"' && quote !== "'") return null
    reader.at += 1
    const raw = reader.through(quote)
    const value = raw === null ? null : decoded(raw)
    if (value === null) return null
    attributes.push([attribute, value])
  }
}

export function readMarkup(text: string, bounds: MarkupBounds): MarkupElement | MarkupRefusal {
  const reader = new Reader(text)
  if (!prolog(reader) || !reader.starts("<")) return "type"
  const open: MarkupElement[] = []
  let root: MarkupElement | undefined
  let elements = 0
  while (reader.at < text.length) {
    if (root !== undefined && open.length === 0) {
      if (!skipMisc(reader) || reader.at < text.length) return "type"
      break
    }
    if (reader.starts("<!--")) {
      reader.at += 4
      const comment = reader.through("-->")
      if (comment === null || comment.includes("--")) return "type"
    } else if (reader.starts("<![CDATA[")) {
      reader.at += 9
      const inside = reader.through("]]>")
      const parent = open.at(-1)
      if (inside === null || parent === undefined) return "type"
      parent.children.push({ text: inside })
    } else if (reader.starts("</")) {
      reader.at += 2
      const name = reader.name()
      reader.skipSpace()
      if (name === null || !reader.starts(">") || open.pop()?.name !== name) return "type"
      reader.at += 1
    } else if (reader.starts("<")) {
      reader.at += 1
      const tag = startTag(reader)
      if (tag === null) return "type"
      elements += 1
      if (elements > bounds.elements) return "size"
      const parent = open.at(-1)
      if (parent === undefined) {
        if (root !== undefined) return "type"
        root = tag.element
      } else parent.children.push(tag.element)
      if (!tag.closed) open.push(tag.element)
      if (open.length > bounds.depth) return "size"
    } else {
      const end = text.indexOf("<", reader.at)
      const raw = text.slice(reader.at, end < 0 ? text.length : end)
      const parent = open.at(-1)
      const words = decoded(raw)
      if (parent === undefined || words === null || raw.includes("]]>")) return "type"
      parent.children.push({ text: words })
      reader.at += raw.length
    }
  }
  return root !== undefined && open.length === 0 ? root : "type"
}

export const escaped = (text: string): string =>
  text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;")

export function writeMarkup(element: MarkupElement): string {
  const attributes = element.attributes.map(([name, value]) => ` ${name}="${escaped(value)}"`).join("")
  if (element.children.length === 0) return `<${element.name}${attributes}/>`
  const inside = element.children.map((child) => ("text" in child ? escaped(child.text) : writeMarkup(child))).join("")
  return `<${element.name}${attributes}>${inside}</${element.name}>`
}
