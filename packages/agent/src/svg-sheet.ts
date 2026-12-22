import { quote } from "@airdesign/taste"
import { declarations, textOf, type Element, type Style } from "./svg-read.js"

type Compound = { readonly tag?: string; readonly id?: string; readonly classes: readonly string[] }
type Step = { readonly compound: Compound; readonly via: "self" | "parent" | "ancestor" }
type Rule = { readonly steps: readonly Step[]; readonly weight: number; readonly order: number; readonly style: Style }

const word = /^[\w-]+$/

function compoundOf(token: string): Compound | undefined {
  const [head = "", ...rest] = token.split(/(?=[.#])/)
  const tagged = !head.startsWith(".") && !head.startsWith("#")
  if (tagged && head !== "*" && !word.test(head)) return undefined
  const parts = tagged ? rest : [head, ...rest]
  if (!parts.every((part) => word.test(part.slice(1)))) return undefined
  const ids = parts.filter((part) => part.startsWith("#")).map((part) => part.slice(1))
  if (ids.length > 1) return undefined
  return {
    ...(tagged && head !== "*" ? { tag: head } : {}),
    ...(ids[0] === undefined ? {} : { id: ids[0] }),
    classes: parts.filter((part) => part.startsWith(".")).map((part) => part.slice(1)),
  }
}

function stepsOf(selector: string): readonly Step[] | undefined {
  const tokens = selector.replaceAll(">", " > ").trim().split(/\s+/)
  const steps: Step[] = []
  let via: Step["via"] = "self"
  for (let at = tokens.length - 1; at >= 0; at -= 1) {
    const token = tokens[at]!
    if (token === ">") {
      if (via !== "ancestor" || steps.length === 0) return undefined
      via = "parent"
      continue
    }
    const compound = compoundOf(token)
    if (compound === undefined) return undefined
    steps.push({ compound, via })
    via = "ancestor"
  }
  return steps.length === 0 || via === "parent" ? undefined : steps
}

const weightOf = (steps: readonly Step[]) =>
  steps.reduce(
    (sum, { compound }) =>
      sum + (compound.id === undefined ? 0 : 1_000_000) + compound.classes.length * 1_000 + (compound.tag ? 1 : 0),
    0,
  )

function blockEnd(css: string, open: number): number {
  let depth = 0
  for (let at = open; at < css.length; at += 1) {
    if (css[at] === "{") depth += 1
    else if (css[at] === "}" && --depth === 0) return at
  }
  return css.length
}

function withoutComments(css: string): string {
  let out = ""
  let at = 0
  while (at < css.length) {
    const open = css.indexOf("/*", at)
    if (open === -1) return out + css.slice(at)
    out += css.slice(at, open) + " "
    const close = css.indexOf("*/", open + 2)
    at = close === -1 ? css.length : close + 2
  }
  return out
}

function rulesIn(css: string, rules: Rule[], skip: (note: string) => void) {
  let at = 0
  while (at < css.length) {
    const open = css.indexOf("{", at)
    const semicolon = css.indexOf(";", at)
    const head = css.slice(at, open === -1 ? css.length : open).trim()
    if (head.startsWith("@") && semicolon !== -1 && (open === -1 || semicolon < open)) {
      at = semicolon + 1
      continue
    }
    if (open === -1) return
    const close = blockEnd(css, open)
    at = close + 1
    if (head.startsWith("@")) continue
    const style = declarations(css.slice(open + 1, close))
    for (const selector of head.split(",").map((part) => part.trim())) {
      if (selector === "") continue
      const steps = stepsOf(selector)
      if (steps === undefined) {
        skip(`The style rule ${quote(selector)} uses a selector this import does not read, so it is left out.`)
        continue
      }
      rules.push({ steps, weight: weightOf(steps), order: rules.length, style })
    }
  }
}

const fits = ({ tag, id, classes }: Compound, element: Element) => {
  if (tag !== undefined && tag !== element.name) return false
  if (id !== undefined && id !== element.attrs.id) return false
  if (classes.length === 0) return true
  const own = (element.attrs.class ?? "").split(/\s+/)
  return classes.every((name) => own.includes(name))
}

function matches(steps: readonly Step[], chain: readonly Element[]): boolean {
  const failed = new Set<number>()
  const from = (step: number, at: number): boolean => {
    if (step === steps.length) return true
    const key = step * chain.length + at
    if (failed.has(key)) return false
    const { compound, via } = steps[step]!
    const found =
      via === "self"
        ? fits(compound, chain[at]!) && from(step + 1, at)
        : via === "parent"
          ? at > 0 && fits(compound, chain[at - 1]!) && from(step + 1, at - 1)
          : chain.slice(0, at).some((element, up) => fits(compound, element) && from(step + 1, up))
    if (!found) failed.add(key)
    return found
  }
  return from(0, chain.length - 1)
}

const empty: Style = {}

export function sheetOf(root: Element, skip: (note: string) => void): (element: Element) => Style {
  const rules: Rule[] = []
  const read = (element: Element) => {
    if (element.name === "style" && (element.attrs.type ?? "text/css") === "text/css")
      rulesIn(withoutComments(textOf(element)), rules, skip)
    for (const child of element.children) if (typeof child !== "string") read(child)
  }
  read(root)
  if (rules.length === 0) return () => empty
  rules.sort((a, b) => a.weight - b.weight || a.order - b.order)
  const styles = new Map<Element, Style>()
  const chain: Element[] = []
  const walk = (element: Element) => {
    chain.push(element)
    const matched = rules.filter((rule) => matches(rule.steps, chain))
    if (matched.length > 0) styles.set(element, Object.assign({}, ...matched.map((rule) => rule.style)) as Style)
    for (const child of element.children) if (typeof child !== "string") walk(child)
    chain.pop()
  }
  walk(root)
  return (element) => styles.get(element) ?? empty
}
