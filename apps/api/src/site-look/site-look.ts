import type { SiteLook, SitePart } from "@airdesign/agent"
import { parse } from "parse5"

import { attributeOf, cascadeOf, type Element, elementsIn, parentOf, type Values } from "./cascade.js"
import { shadeOf } from "./shade.js"
import { commaList, sheetOf } from "./sheet.js"

const deepest = 200
const mostElements = 30_000
const longestText = 240
const longestButton = 32
const most = { headline: 3, heading: 14, text: 10, button: 6 } as const
const unseen = new Set(["script", "style", "template", "noscript", "svg", "footer", "dialog", "iframe", "head"])
const inline = new Set(["span", "a", "b", "i", "em", "strong", "mark", "u", "small", "sup", "sub", "font", "code"])
const boxed = /^(?:block|flex|grid|table|list-item)/
const parts: Readonly<Record<string, SitePart>> = {
  h1: "headline",
  h2: "heading",
  h3: "heading",
  p: "text",
  a: "button",
  button: "button",
}
const generic = /^(?:sans-serif|serif|monospace|cursive|fantasy|inherit|initial|unset|emoji|math)$|fallback|emoji/i

const otherLook = [
  /\.(?:dark|light)(?:-theme|-mode)?(?=[\s.,:>{)])/,
  /\[data-[\w-]{1,30}=["']?(?:dark|light)\b/,
  /prefers-color-scheme\s?:\s?dark/,
]

const isHidden = (element: Element) =>
  unseen.has(element.tagName) ||
  attributeOf(element, "aria-hidden") === "true" ||
  attributeOf(element, "hidden") !== undefined

const tidy = (text: string) => text.replace(/\s+/g, " ").trim()

type Read = (element: Element) => Values

function saidIn(element: Element, valuesOf: Read, depth = 0): string {
  const label = attributeOf(element, "aria-label")
  if (depth === 0 && label !== undefined && element.tagName.startsWith("h")) return label
  if (depth > 30) return ""
  return element.childNodes
    .map((child) => {
      if ("value" in child) return child.value
      if (!("tagName" in child) || isHidden(child)) return ""
      const said = saidIn(child, valuesOf, depth + 1)
      const isInline = inline.has(child.tagName) && !boxed.test(valuesOf(child).get("display") ?? "")
      return isInline ? said : ` ${said} `
    })
    .join("")
}

const plainIn = (element: Element): string => saidIn(element, () => new Map())

function elementsOf(html: Element, isLeft: (element: Element) => boolean): readonly Element[] {
  const found: Element[] = []
  const left: { readonly element: Element; readonly depth: number }[] = [{ element: html, depth: 0 }]
  for (let count = 0; count < mostElements; count += 1) {
    const next = left.pop()
    if (next === undefined) break
    const { element, depth } = next
    if (isLeft(element)) continue
    found.push(element)
    if (depth < deepest)
      for (const child of elementsIn(element).toReversed()) left.push({ element: child, depth: depth + 1 })
  }
  return found
}

function isShown(element: Element, valuesOf: Read): boolean {
  for (let up: Element | undefined = element; up !== undefined; up = parentOf(up))
    if (valuesOf(up).get("display") === "none") return false
  return valuesOf(element).get("visibility") !== "hidden"
}

function speaking(element: Element): Element {
  const inner = element.childNodes.find((child) => ("value" in child ? child.value.trim() !== "" : "tagName" in child))
  const holds = inner !== undefined && "tagName" in inner && !isHidden(inner) && tidy(plainIn(inner)) !== ""
  return holds ? speaking(inner) : element
}

const solid = (text: string | undefined) => {
  const shade = text === undefined ? undefined : shadeOf(text)
  return shade === undefined || shade.alpha < 0.9 ? undefined : shade.color
}

const familyOf = (values: Values) =>
  commaList(values.get("font-family") ?? "")
    .map((name) => name.replace(/^["']|["']$/g, ""))
    .find((name) => !generic.test(name))

export type SitePage = {
  readonly sheets: readonly string[]
  readonly look: (styles: readonly string[]) => SiteLook
}

export function sitePage(html: string, base: URL): SitePage {
  const root = parse(html).childNodes.find((node): node is Element => "tagName" in node)
  const all = root === undefined ? [] : elementsOf(root, () => false)
  const links = all.flatMap((element) => {
    const href = element.tagName === "link" ? attributeOf(element, "href") : undefined
    const isStyle = /stylesheet/i.test(attributeOf(element, "rel") ?? "") || attributeOf(element, "as") === "style"
    if (href === undefined || !isStyle || attributeOf(element, "media") === "print") return []
    return URL.canParse(href, base.href) ? [new URL(href, base.href).href] : []
  })
  return {
    sheets: [...new Set(links)],
    look: (styles) =>
      root === undefined ? { words: [], fonts: [], colors: [], twoLooks: false } : lookOf(root, all, styles),
  }
}

function lookOf(root: Element, all: readonly Element[], styles: readonly string[]): SiteLook {
  const seen = elementsOf(root, isHidden)
  const own = all
    .filter(({ tagName }) => tagName === "style")
    .map((element) => element.childNodes.map((node) => ("value" in node ? node.value : "")).join(""))
  const css = [...styles, ...own]
  const valuesOf = cascadeOf(css.map(sheetOf))
  const facts = all.filter(({ tagName }) => tagName === "meta" || tagName === "title")
  const metaOf = (...names: readonly string[]) =>
    names
      .map((name) => facts.find((each) => [attributeOf(each, "name"), attributeOf(each, "property")].includes(name)))
      .map((each) => tidy(each === undefined ? "" : (attributeOf(each, "content") ?? "")))
      .find((text) => text !== "")
  const title = facts.find(({ tagName }) => tagName === "title")
  const words: { part: SitePart; text: string }[] = []
  const fonts = new Map<SitePart, SiteLook["fonts"][number]>()
  const colors: SiteLook["colors"][number][] = []
  const colored = (part: SiteLook["colors"][number]["part"], text: string | undefined) => {
    const color = solid(text)
    if (color !== undefined && !colors.some((each) => each.part === part && each.color === color))
      colors.push({ part, color })
  }
  const body = seen.find(({ tagName }) => tagName === "body")
  const page = [body, root].map((each) => each && solid(valuesOf(each).get("background-color"))).find(Boolean)
  colored("page", page ?? "white")
  colored("theme", metaOf("theme-color"))
  for (const element of seen) {
    const part = parts[element.tagName]
    if (part === undefined || words.filter((each) => each.part === part).length >= most[part]) continue
    const text = tidy(saidIn(element, valuesOf))
    if (text === "" || text.length > longestText || words.some((each) => each.text === text)) continue
    if (part === "button" && text.length > longestButton) continue
    if (/^skip to\b/i.test(text)) continue
    if (!isShown(element, valuesOf)) continue
    const values = valuesOf(speaking(element))
    const ground = solid(valuesOf(element).get("background-color"))
    if (part === "button" && (ground === undefined || ground === page)) continue
    words.push({ part, text })
    const family = familyOf(values)
    if (family !== undefined && !fonts.has(part))
      fonts.set(part, { part, family, weight: values.get("font-weight") ?? "400" })
    if (part === "button") colored("button words", values.get("color"))
    if (part === "button") colored("button", ground)
    else if (!colors.some((each) => each.part === part)) colored(part, values.get("color") ?? "black")
  }
  const name = metaOf("og:site_name", "application-name", "apple-mobile-web-app-title")
  const about = metaOf("description", "og:description")
  return {
    ...(name === undefined && title === undefined
      ? {}
      : { name: name ?? tidy(title === undefined ? "" : plainIn(title)).slice(0, longestText) }),
    ...(about === undefined ? {} : { about: about.slice(0, 2 * longestText) }),
    words,
    fonts: [...fonts.values()],
    colors,
    twoLooks: css.some((text) => otherLook.some((look) => look.test(text))),
  }
}
