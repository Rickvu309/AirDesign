import type { DefaultTreeAdapterTypes } from "parse5"

import { commaList, type Declared, type Rule, type Sheet, sheetOf } from "./sheet.js"

export type Element = DefaultTreeAdapterTypes.Element
type Weight = readonly [number, number, number]
type Test = (element: Element) => boolean
type Way = " " | ">" | "+" | "~"
type Compound = { readonly test: Test; readonly way: Way | undefined; readonly weight: Weight; readonly key: string }
type Kept = { readonly rule: Rule; readonly order: number; readonly rank: number }
type Won = { readonly value: string; readonly standing: readonly number[] }
export type Values = ReadonlyMap<string, string>

const inherited = new Set(["color", "color-scheme", "font-family", "font-weight", "text-transform", "visibility"])
const deepestVariable = 16
const longestValue = 2_000
const mostSteps = 400
const name = String.raw`(?:\\.|[\w-]|[^\x00-\x7f])+`
const piece = new RegExp(String.raw`(\*)|(${name})|#(${name})|\.(${name})|(\[)|(::?[\w-]+)(\()?`, "y")

export const attributeOf = (element: Element, wanted: string) =>
  element.attrs.find((attribute) => attribute.name === wanted)?.value
export const parentOf = (element: Element): Element | undefined => {
  const parent = element.parentNode
  return parent !== null && "tagName" in parent ? parent : undefined
}
export const elementsIn = (element: Element): readonly Element[] =>
  element.childNodes.filter((child): child is Element => "tagName" in child)

const classes = new WeakMap<Element, ReadonlySet<string>>()
function classesOf(element: Element): ReadonlySet<string> {
  const before = classes.get(element)
  if (before !== undefined) return before
  const found = new Set((attributeOf(element, "class") ?? "").split(/\s+/).filter((each) => each !== ""))
  classes.set(element, found)
  return found
}

const unescaped = (text: string) =>
  text.replace(/\\(?:([0-9a-f]{1,6})\s?|(.))/gi, (_, code: string | undefined, plain: string | undefined) =>
    code === undefined
      ? (plain ?? "")
      : String.fromCodePoint(Math.min(Number.parseInt(code, 16), 0x10_ff_ff) || 0xff_fd),
  )

const holds: Readonly<Record<string, (value: string, asked: string) => boolean>> = {
  "~": (value, asked) => value.split(/\s+/).includes(asked),
  "|": (value, asked) => value === asked || value.startsWith(`${asked}-`),
  "^": (value, asked) => value.startsWith(asked),
  $: (value, asked) => value.endsWith(asked),
  "*": (value, asked) => value.includes(asked),
}

function attributeTest(text: string): Test {
  const equals = text.indexOf("=")
  const how = holds[text[equals - 1] ?? ""]
  const said = equals === -1 ? text : text.slice(0, how === undefined ? equals : equals - 1)
  const wanted = said.trim().toLowerCase()
  const asked = text
    .slice(equals + 1)
    .trim()
    .replace(/\s[is]$/i, "")
    .replace(/^["']|["']$/g, "")
  return (element) => {
    const value = attributeOf(element, wanted)
    return value !== undefined && (equals === -1 || (how === undefined ? value === asked : how(value, asked)))
  }
}

function pastRound(text: string, from: number): number {
  let depth = 1
  for (let at = from; at < text.length; at += 1) {
    if (text[at] === "(") depth += 1
    if (text[at] === ")") depth -= 1
    if (depth === 0) return at
  }
  return text.length
}

const heaviest = (weights: readonly Weight[]): Weight =>
  weights.toSorted((one, two) => two[0] - one[0] || two[1] - one[1] || two[2] - one[2])[0] ?? [0, 0, 0]
const added = (one: Weight, two: Weight): Weight => [one[0] + two[0], one[1] + two[1], one[2] + two[2]]

function sameTag(element: Element): readonly Element[] {
  const parent = parentOf(element)
  return parent === undefined ? [] : elementsIn(parent).filter(({ tagName }) => tagName === element.tagName)
}

const placed: Readonly<Record<string, Test>> = {
  ":root": (element) => element.tagName === "html",
  ":first-child": (element) => {
    const parent = parentOf(element)
    return parent !== undefined && elementsIn(parent)[0] === element
  },
  ":last-child": (element) => {
    const parent = parentOf(element)
    return parent !== undefined && elementsIn(parent).at(-1) === element
  },
  ":first-of-type": (element) => sameTag(element)[0] === element,
  ":last-of-type": (element) => sameTag(element).at(-1) === element,
  ":link": (element) => element.tagName === "a",
  ":any-link": (element) => element.tagName === "a",
  ":enabled": () => true,
}

function compoundOf(text: string, depth: number): Omit<Compound, "way"> | undefined {
  const tests: Test[] = []
  let weight: Weight = [0, 0, 0]
  let key = "*"
  let at = 0
  while (at < text.length) {
    piece.lastIndex = at
    const found = piece.exec(text)
    if (found === null) return undefined
    at = piece.lastIndex
    const [, all, tag, id, className, attribute, pseudo, round] = found
    if (all !== undefined) continue
    if (tag !== undefined) {
      const wanted = tag.toLowerCase()
      tests.push((element) => element.tagName === wanted)
      weight = added(weight, [0, 0, 1])
      if (key === "*") key = wanted
    } else if (id !== undefined) {
      const wanted = unescaped(id)
      tests.push((element) => attributeOf(element, "id") === wanted)
      weight = added(weight, [1, 0, 0])
      key = `#${wanted}`
    } else if (className !== undefined) {
      const wanted = unescaped(className)
      tests.push((element) => classesOf(element).has(wanted))
      weight = added(weight, [0, 1, 0])
      if (!key.startsWith("#")) key = `.${wanted}`
    } else if (attribute !== undefined) {
      const end = text.indexOf("]", at)
      if (end === -1) return undefined
      tests.push(attributeTest(text.slice(at, end)))
      at = end + 1
      weight = added(weight, [0, 1, 0])
    } else if (round !== undefined) {
      const end = pastRound(text, at)
      const inner = commaList(text.slice(at, end)).map((each) => selectorOf(each, depth + 1))
      at = end + 1
      const any: Test = (element) => inner.some((each) => each !== undefined && matches(element, each))
      if (pseudo === ":where" || pseudo === ":is") tests.push(any)
      else if (pseudo === ":not") tests.push((element) => !any(element))
      else return undefined
      if (pseudo !== ":where") weight = added(weight, heaviest(inner.map((each) => weightOf(each ?? []))))
    } else {
      const test = placed[pseudo ?? ""]
      if (test === undefined) return undefined
      tests.push(test)
      weight = added(weight, [0, 1, 0])
    }
  }
  return { test: (element) => tests.every((test) => test(element)), weight, key }
}

const weightOf = (compounds: readonly Compound[]) =>
  compounds.reduce<Weight>((sum, compound) => added(sum, compound.weight), [0, 0, 0])

function piecesOf(selector: string): readonly { readonly text: string; readonly way: Way | undefined }[] {
  const pieces: { text: string; way: Way | undefined }[] = []
  let depth = 0
  let text = ""
  let way: Way | undefined
  for (let at = 0; at < selector.length; at += 1) {
    const mark = selector[at] ?? ""
    if (mark === "\\") {
      text += mark + (selector[at + 1] ?? "")
      at += 1
      continue
    }
    if (mark === "(" || mark === "[") depth += 1
    if (mark === ")" || mark === "]") depth -= 1
    if (depth > 0 || !/[\s>+~]/.test(mark)) {
      text += mark
      continue
    }
    if (text !== "") {
      pieces.push({ text, way })
      text = ""
      way = " "
    }
    if (mark === ">" || mark === "+" || mark === "~") way = mark
  }
  return text === "" ? pieces : [...pieces, { text, way }]
}

function selectorOf(selector: string, depth = 0): readonly Compound[] | undefined {
  if (depth > 4) return undefined
  const compounds = piecesOf(selector.trim()).map(({ text, way }) => {
    const compound = compoundOf(text, depth)
    return compound === undefined ? undefined : { ...compound, way }
  })
  return compounds.length === 0 || compounds.includes(undefined) ? undefined : (compounds as readonly Compound[])
}

function before(element: Element): readonly Element[] {
  const parent = parentOf(element)
  const all = parent === undefined ? [] : elementsIn(parent)
  return all.slice(0, Math.max(0, all.indexOf(element))).toReversed()
}

function matches(start: Element, compounds: readonly Compound[]): boolean {
  let steps = 0
  const from = (element: Element, at: number): boolean => {
    steps += 1
    const compound = compounds[at]
    if (steps > mostSteps || compound === undefined || !compound.test(element)) return false
    if (at === 0) return true
    if (compound.way === "+")
      return before(element)
        .slice(0, 1)
        .some((each) => from(each, at - 1))
    if (compound.way === "~") return before(element).some((each) => from(each, at - 1))
    for (let up = parentOf(element); up !== undefined; up = parentOf(up)) {
      if (from(up, at - 1)) return true
      if (compound.way === ">" || steps > mostSteps) return false
    }
    return false
  }
  return from(start, compounds.length - 1)
}

const over = (one: readonly number[], two: readonly number[]) => {
  const at = one.findIndex((value, index) => value !== two[index])
  return at === -1 || (one[at] ?? 0) > (two[at] ?? 0)
}

const later = "\0"
const longhands: Readonly<Record<string, readonly string[]>> = {
  background: ["background-color", "background-image"],
  font: ["font-family", "font-weight"],
}

function wordsOf(value: string): readonly string[] {
  const words: string[] = []
  let [depth, word] = [0, ""]
  for (const mark of value) {
    if (mark === "(") depth += 1
    if (mark === ")") depth -= 1
    if (depth === 0 && /\s/.test(mark)) {
      if (word !== "") words.push(word)
      word = ""
    } else word += mark
  }
  return word === "" ? words : [...words, word]
}

const picture = /gradient\(|url\(|image-set\(/i
const placing = new Set(
  "/ scroll fixed local center top bottom left right cover contain auto repeat no-repeat repeat-x repeat-y space round border-box padding-box content-box text none".split(
    " ",
  ),
)
const isColour = (word: string) =>
  !picture.test(word) && !/^[-+.\d]|^calc\(/.test(word) && !placing.has(word.toLowerCase()) && !word.startsWith("/")

const fontSize =
  /^(?:[\d.]+(?:[a-z]+|%)|(?:calc|clamp|min|max)\(|(?:xx?-|xxx-)?(?:small|large)$|medium$|smaller$|larger$)/i

function shorthand(said: string, value: string): readonly string[] {
  if (/^(?:inherit|initial|unset|revert|revert-layer)$/i.test(value)) return [value, value]
  if (said === "background") {
    const color = wordsOf(commaList(value).at(-1) ?? "").find(isColour)
    return [color ?? "transparent", picture.test(value) ? value : "none"]
  }
  const words = wordsOf(value)
  const size = words.findIndex((word) => fontSize.test(word))
  const family = words.slice(words[size + 1] === "/" ? size + 3 : size + 1).join(" ")
  const weight = words.slice(0, Math.max(0, size)).find((word) => /^(?:\d{3}|bold)$/i.test(word)) ?? "400"
  return size === -1 || family === "" ? [] : [family, weight]
}

function longhand({ name: said, value, important }: Declared): readonly Declared[] {
  const names = longhands[said]
  if (names === undefined) return [{ name: said, value, important }]
  if (/\bvar\(/i.test(value)) return names.map((each) => ({ name: each, value: `${later}${said}:${value}`, important }))
  const values = shorthand(said, value)
  return names.flatMap((each, at) => (values[at] === undefined ? [] : [{ name: each, value: values[at], important }]))
}

function filled(value: string, variables: ReadonlyMap<string, string>, depth = 0): string | undefined {
  const start = value.search(/\bvar\(/i)
  if (start === -1) return value
  if (depth > deepestVariable || value.length > longestValue) return undefined
  const end = pastRound(value, start + 4)
  const inside = value.slice(start + 4, end)
  const comma = inside.indexOf(",")
  const asked = (comma === -1 ? inside : inside.slice(0, comma)).trim()
  const found = variables.get(asked) ?? (comma === -1 ? undefined : inside.slice(comma + 1).trim())
  return found === undefined
    ? undefined
    : filled(value.slice(0, start) + found + value.slice(end + 1), variables, depth + 1)
}

function settled(said: string, value: string, variables: ReadonlyMap<string, string>): string | undefined {
  if (!value.startsWith(later)) return filled(value, variables)?.trim()
  const colon = value.indexOf(":")
  const short = value.slice(later.length, colon)
  const full = filled(value.slice(colon + 1), variables)?.trim()
  return full === undefined ? undefined : shorthand(short, full)[longhands[short]?.indexOf(said) ?? -1]
}

const bareTag: Readonly<Record<string, string>> = { h1: "700", h2: "700", h3: "700", b: "700", strong: "700" }

export function cascadeOf(sheets: readonly Sheet[]): (element: Element) => Values {
  const layers = [...new Set(sheets.flatMap((sheet) => sheet.layers))]
  const ranks = new Map(layers.map((layer, at) => [layer, at]))
  const byKey = new Map<string, Kept[]>()
  const read = new Map<string, readonly Compound[] | undefined>()
  const compoundsOf = (selector: string) => {
    if (!read.has(selector)) read.set(selector, selectorOf(selector))
    return read.get(selector)
  }
  let order = 0
  for (const rule of sheets.flatMap((sheet) => sheet.rules)) {
    order += 1
    const key = compoundsOf(rule.selector)?.at(-1)?.key
    if (key === undefined) continue
    const kept = { rule, order, rank: rule.layer === undefined ? layers.length : (ranks.get(rule.layer) ?? 0) }
    const same = byKey.get(key)
    if (same === undefined) byKey.set(key, [kept])
    else same.push(kept)
  }
  const known = new WeakMap<Element, Values>()
  const own = (element: Element): ReadonlyMap<string, Won> => {
    const keys = ["*", element.tagName, `#${attributeOf(element, "id") ?? ""}`]
    const kept = [...keys, ...[...classesOf(element)].map((each) => `.${each}`)].flatMap((key) => byKey.get(key) ?? [])
    const won = new Map<string, Won>()
    const land = (declared: readonly Declared[], standing: readonly number[], rank: number) => {
      for (const { name: said, value, important } of declared.flatMap(longhand)) {
        const now = [important ? 1 : 0, important ? -rank : rank, ...standing]
        const held = won.get(said)
        if (held === undefined || over(now, held.standing)) won.set(said, { value, standing: now })
      }
    }
    for (const { rule, order: at, rank } of kept) {
      const compounds = compoundsOf(rule.selector)
      if (compounds !== undefined && matches(element, compounds))
        land(rule.declared, [...weightOf(compounds), at], rank)
    }
    const inline = attributeOf(element, "style")
    if (inline !== undefined && inline.length <= longestValue)
      for (const rule of sheetOf(`x{${inline}}`).rules) land(rule.declared, [2, 0, 0, order], layers.length + 1)
    return won
  }
  const valuesOf = (element: Element): Values => {
    const before_ = known.get(element)
    if (before_ !== undefined) return before_
    const parent = parentOf(element)
    const above: Values = parent === undefined ? new Map() : valuesOf(parent)
    const values = new Map([...above].filter(([said]) => said.startsWith("--") || inherited.has(said)))
    const won = own(element)
    for (const [said, { value }] of won) if (said.startsWith("--")) values.set(said, value)
    const bare = bareTag[element.tagName]
    if (bare !== undefined) values.set("font-weight", bare)
    if (element.tagName === "button") {
      values.set("color", "black")
      values.set("font-weight", "400")
      values.delete("font-family")
    }
    if (element.tagName === "a") values.set("color", "-webkit-link")
    for (const [said, { value }] of won) {
      if (said.startsWith("--")) continue
      const full = settled(said, value, values)
      if (full === undefined || full === "inherit" || full === "unset") {
        if (inherited.has(said) && above.has(said)) values.set(said, above.get(said) ?? "")
        else values.delete(said)
      } else if (!full.startsWith("revert") && (full !== "currentcolor" || said !== "color")) values.set(said, full)
    }
    known.set(element, values)
    return values
  }
  return valuesOf
}
