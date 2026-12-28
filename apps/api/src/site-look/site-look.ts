import type { SiteLook, SitePart } from "@airdesign/agent"
import { parse } from "parse5"

import { attributeOf, cascadeOf, type Element, parentOf, type Values } from "./cascade.js"
import { mediaFits } from "./media.js"
import { isLeftOut, isShown, type Read, saidBy, speaking, walked } from "./page-words.js"
import { shadeOf } from "./shade.js"
import { commaList, type Sheet, sheetOf } from "./sheet.js"

const longestText = 240
const longestButton = 32
const longestFamily = 60
const most = { headline: 3, heading: 14, text: 10, button: 6 } as const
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

type Styles = ReadonlyMap<string, string>
export type SitePage = {
  readonly sheets: readonly string[]
  readonly imports: (styles: Styles) => readonly string[]
  readonly look: (styles: Styles) => SiteLook
}

type Piece = { readonly css: string; readonly base: URL } | { readonly address: string }

const tidy = (text: string) => text.replace(/\s+/g, " ").trim()
const textOf = (element: Element) => element.childNodes.map((node) => ("value" in node ? node.value : "")).join("")
const addressOf = (href: string, base: URL) =>
  URL.canParse(href, base.href) ? new URL(href, base.href).href : undefined

const solid = (text: string | undefined) => {
  const shade = text === undefined ? undefined : shadeOf(text)
  return shade === undefined || shade.alpha < 0.9 ? undefined : shade.color
}

const isClear = (values: Values) => {
  const color = values.get("background-color") ?? "transparent"
  const isNone = color === "transparent" || color === "initial" || shadeOf(color)?.alpha === 0
  return isNone && (values.get("background-image") ?? "none") === "none"
}

const familyOf = (values: Values) =>
  commaList(values.get("font-family") ?? "")
    .map((name) => name.replace(/^["']|["']$/g, ""))
    .find((name) => !generic.test(name) && name.length <= longestFamily)

function piecesOf(all: readonly Element[], page: URL): readonly Piece[] {
  const href = all.find(({ tagName }) => tagName === "base")
  const base = new URL(addressOf((href && attributeOf(href, "href")) ?? "", page) ?? page.href)
  const linked = (element: Element, isStyle: boolean) =>
    isStyle ? addressOf(attributeOf(element, "href") ?? "", base) : undefined
  const pieces = all.flatMap((element): Piece[] => {
    const loaded = attributeOf(element, "onload") ?? ""
    const media = /\bmedia\b/.test(loaded) ? "" : (attributeOf(element, "media") ?? "")
    if (!mediaFits(media)) return []
    if (element.tagName === "style") return [{ css: textOf(element), base }]
    const kinds = (attributeOf(element, "rel") ?? "").toLowerCase().split(/\s+/)
    const isStyle = kinds.includes("stylesheet") && !kinds.includes("alternate")
    const address = linked(element, element.tagName === "link" && (isStyle || /stylesheet/.test(loaded)))
    return address === undefined ? [] : [{ address }]
  })
  return pieces
}

export function sitePage(html: string, page: URL): SitePage {
  const root = parse(html).childNodes.find((node): node is Element => "tagName" in node)
  const all = root === undefined ? [] : walked(root, () => false)
  const pieces = piecesOf(all, page)
  const sheets = [...new Set(pieces.flatMap((piece) => ("address" in piece ? [piece.address] : [])))]
  const read = new Map<string, Sheet>()
  const sheet = (css: string) => {
    const found = read.get(css) ?? sheetOf(css)
    read.set(css, found)
    return found
  }
  const importsOf = (css: string, base: URL) => sheet(css).imports.flatMap((href) => addressOf(href, base) ?? [])
  const cssOf = (piece: Piece, styles: Styles) =>
    "css" in piece ? piece : { css: styles.get(piece.address) ?? "", base: new URL(piece.address) }
  const imports = (styles: Styles) =>
    pieces
      .map((piece) => cssOf(piece, styles))
      .flatMap(({ css, base }) => importsOf(css, base))
      .filter((address) => !styles.has(address))
  return {
    sheets,
    imports: (styles) => [...new Set(imports(styles))],
    look: (styles) => {
      if (root === undefined) return { words: [], fonts: [], colors: [], twoLooks: false }
      const css = pieces
        .map((piece) => cssOf(piece, styles))
        .flatMap(({ css, base }) => [...importsOf(css, base).map((address) => styles.get(address) ?? ""), css])
      const isWhole = sheets.every((address) => styles.has(address)) && imports(styles).length === 0
      const media = all.map((element) => attributeOf(element, "media") ?? "").join(" ")
      const twoLooks = [media, ...css].some((text) => otherLook.some((look) => look.test(text)))
      return { ...lookOf(root, all, cascadeOf(css.map(sheet)), isWhole), twoLooks }
    },
  }
}

function groundOf(
  from: Element | undefined,
  valuesOf: Read,
  isPlain: boolean,
  ink: string | undefined,
): string | undefined {
  for (let up = from; up !== undefined; up = parentOf(up)) {
    const values = valuesOf(up)
    if (isClear(values)) continue
    const isBar = up.tagName === "header" || up.tagName === "nav"
    const page = isBar ? groundOf(parentOf(up), valuesOf, isPlain, ink) : undefined
    const own =
      (values.get("background-image") ?? "none") === "none" ? solid(values.get("background-color")) : undefined
    return [page, own].find((color) => color !== undefined && color !== ink)
  }
  return isPlain ? [solid("white")].find((color) => color !== ink) : undefined
}

function lookOf(root: Element, all: readonly Element[], valuesOf: Read, isWhole: boolean): Omit<SiteLook, "twoLooks"> {
  const seen = walked(root, isLeftOut)
  const facts = all.filter(({ tagName }) => tagName === "meta" || tagName === "title")
  const metaOf = (...names: readonly string[]) =>
    names
      .map((name) => facts.find((each) => [attributeOf(each, "name"), attributeOf(each, "property")].includes(name)))
      .map((each) => tidy(each === undefined ? "" : (attributeOf(each, "content") ?? "")))
      .find((text) => text !== "")
  const words: { part: SitePart; text: string }[] = []
  const fonts = new Map<SitePart, SiteLook["fonts"][number]>()
  const colors: SiteLook["colors"][number][] = []
  const colored = (part: SiteLook["colors"][number]["part"], color: string | undefined) => {
    if (color !== undefined && !colors.some((each) => each.part === part && each.color === color))
      colors.push({ part, color })
  }
  const isPlain = isWhole && !/dark/.test(valuesOf(root).get("color-scheme") ?? "")
  const inkOf = (values: Values) => solid(values.get("color") ?? (isPlain ? "black" : undefined))
  const shown = (part: SitePart) => seen.find((each) => parts[each.tagName] === part && isShown(each, valuesOf))
  const first = shown("headline") ?? shown("heading") ?? seen.find(({ tagName }) => tagName === "body") ?? root
  const page = groundOf(first, valuesOf, isPlain, inkOf(valuesOf(speaking(first, valuesOf))))
  colored("page", page)
  colored("theme", solid(metaOf("theme-color")))
  for (const element of seen) {
    const part = parts[element.tagName]
    if (part === undefined || words.filter((each) => each.part === part).length >= most[part]) continue
    if (!isShown(element, valuesOf)) continue
    const text = saidBy(element, valuesOf)
    if (text === "" || text.length > longestText || words.some((each) => each.text === text)) continue
    if (/^skip to\b/i.test(text)) continue
    const values = valuesOf(speaking(element, valuesOf))
    if (part === "button") {
      const ground = solid(valuesOf(element).get("background-color"))
      if (ground === undefined || ground === page || text.length > longestButton) continue
      colored("button", ground)
      colored("button words", inkOf(values))
    } else if (!colors.some((each) => each.part === part)) colored(part, inkOf(values))
    words.push({ part, text })
    const family = familyOf(values)
    if (family !== undefined && !fonts.has(part))
      fonts.set(part, { part, family, weight: values.get("font-weight") ?? "400" })
  }
  const title = facts.find(({ tagName }) => tagName === "title")
  const name =
    metaOf("og:site_name", "application-name", "apple-mobile-web-app-title") ?? (title && tidy(textOf(title)))
  const about = metaOf("description", "og:description")
  return {
    ...(name === undefined || name === "" ? {} : { name: name.slice(0, longestText) }),
    ...(about === undefined ? {} : { about: about.slice(0, 2 * longestText) }),
    words,
    fonts: [...fonts.values()],
    colors: words.length === 0 ? colors.filter(({ part }) => part === "theme") : colors,
  }
}
