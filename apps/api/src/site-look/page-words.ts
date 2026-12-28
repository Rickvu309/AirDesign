import { attributeOf, type Element, elementsIn, parentOf, type Values } from "./cascade.js"

export type Read = (element: Element) => Values

const unseen = new Set(["script", "style", "template", "noscript", "svg", "footer", "dialog", "iframe", "head"])
const blocks = new Set(
  "address article aside blockquote br dd div dl dt fieldset figcaption figure form h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section table td th tr ul".split(
    " ",
  ),
)
const deepest = 30

export const isLeftOut = (element: Element) =>
  unseen.has(element.tagName) ||
  attributeOf(element, "aria-hidden") === "true" ||
  attributeOf(element, "hidden") !== undefined

const isGone = (values: Values) => values.get("display") === "none" || values.get("visibility") === "hidden"
const isForReaders = (values: Values) =>
  /^(?:absolute|fixed)$/.test(values.get("position") ?? "") &&
  (/^rect\(\s*[01](?:px)?\b/.test(values.get("clip") ?? "") ||
    /^inset\(\s*(?:50|100)%/.test(values.get("clip-path") ?? "") ||
    /^-\d{3,}/.test(values.get("left") ?? ""))

function isFolded(element: Element): boolean {
  const parent = parentOf(element)
  return parent?.tagName === "details" && attributeOf(parent, "open") === undefined && element.tagName !== "summary"
}

export function isShown(element: Element, valuesOf: Read): boolean {
  for (let up: Element | undefined = element; up !== undefined; up = parentOf(up))
    if (valuesOf(up).get("display") === "none" || isFolded(up) || isForReaders(valuesOf(up))) return false
  return valuesOf(element).get("visibility") !== "hidden"
}

const cased = (text: string, values: Values) => {
  const how = values.get("text-transform")
  if (how === "capitalize") return text.replace(/(?<![\p{L}\p{N}'’])\p{L}/gu, (letter) => letter.toUpperCase())
  return how === "uppercase" ? text.toUpperCase() : how === "lowercase" ? text.toLowerCase() : text
}

function isApart(element: Element, valuesOf: Read): boolean {
  const display = valuesOf(element).get("display")
  return display === undefined ? blocks.has(element.tagName) : !/^(?:inline|contents|ruby)/.test(display)
}

function joined(element: Element, valuesOf: Read, all: boolean, depth: number): string {
  if (depth > deepest) return ""
  const parts = element.childNodes.flatMap((child): { readonly text: string; readonly apart: boolean }[] => {
    if ("value" in child) return [{ text: cased(child.value, valuesOf(element)), apart: false }]
    if (!("tagName" in child)) return []
    if (isLeftOut(child)) return [{ text: "", apart: true }]
    const values = valuesOf(child)
    if (isGone(values) || isFolded(child) || (!all && isForReaders(values))) return []
    return [{ text: joined(child, valuesOf, all, depth + 1), apart: isApart(child, valuesOf) }]
  })
  const isRow = /flex|grid/.test(valuesOf(element).get("display") ?? "")
  const isSpelled = parts.every(({ text }) => text.trim().length <= 1)
  return parts.map(({ text, apart }) => (apart || (isRow && !isSpelled) ? ` ${text} ` : text)).join("")
}

export function saidBy(element: Element, valuesOf: Read): string {
  const label = /^h\d$/.test(element.tagName) ? attributeOf(element, "aria-label") : undefined
  const tidy = (text: string) => text.replace(/\s+/g, " ").trim()
  const seen = tidy(label ?? joined(element, valuesOf, false, 0))
  return seen === "" ? tidy(joined(element, valuesOf, true, 0)) : seen
}

export function speaking(element: Element, valuesOf: Read): Element {
  const inner = element.childNodes.find((child) => ("value" in child ? child.value.trim() !== "" : "tagName" in child))
  const holds =
    inner !== undefined && "tagName" in inner && !isLeftOut(inner) && joined(inner, valuesOf, false, 0).trim() !== ""
  return holds ? speaking(inner, valuesOf) : element
}

export function walked(
  html: Element,
  isLeft: (element: Element) => boolean,
  { deep, many }: { readonly deep: number; readonly many: number } = { deep: 200, many: 30_000 },
): readonly Element[] {
  const found: Element[] = []
  const left: { readonly element: Element; readonly depth: number }[] = [{ element: html, depth: 0 }]
  while (found.length < many) {
    const next = left.pop()
    if (next === undefined) break
    const { element, depth } = next
    if (isLeft(element)) continue
    found.push(element)
    if (depth < deep)
      for (const child of elementsIn(element).toReversed()) left.push({ element: child, depth: depth + 1 })
  }
  return found
}
