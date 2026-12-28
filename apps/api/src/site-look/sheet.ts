export type Declared = { readonly name: string; readonly value: string; readonly important: boolean }
export type Rule = {
  readonly selector: string
  readonly layer: string | undefined
  readonly declared: readonly Declared[]
}
export type Sheet = { readonly rules: readonly Rule[]; readonly layers: readonly string[] }

type Within = { readonly selectors: readonly string[]; readonly layer: string | undefined; readonly depth: number }

const screen = { width: 1440, height: 900 }
const mostRules = 60_000
const deepest = 12
const longestSelector = 400
const mostSelectors = 60
const longestValue = 2_000
const looks =
  /^(?:--[\w-]+|color|background(?:-color|-image)?|font(?:-family|-weight|-size)?|border-radius|letter-spacing|text-transform|display|visibility)$/
const special = /["'(){};]|\/\*|\\/g
const carries = /^@(?:media|supports|layer|container|scope|starting-style)\b/i

function pastString(css: string, at: number): number {
  const quote = css[at]
  for (let index = at + 1; index < css.length; index += 1) {
    if (css[index] === "\\") index += 1
    else if (css[index] === quote || css[index] === "\n") return index + 1
  }
  return css.length
}

function nextEnd(css: string, from: number): number {
  let inside = 0
  special.lastIndex = from
  for (let found = special.exec(css); found !== null; found = special.exec(css)) {
    const [mark] = found
    if (mark === "/*") {
      const end = css.indexOf("*/", found.index + 2)
      special.lastIndex = end === -1 ? css.length : end + 2
    } else if (mark === "\\") special.lastIndex = found.index + 2
    else if (mark === '"' || mark === "'") special.lastIndex = pastString(css, found.index)
    else if (mark === "(") inside += 1
    else if (mark === ")") inside = Math.max(0, inside - 1)
    else if (inside === 0 || mark === "}" || mark === "{") return found.index
  }
  return css.length
}

function pastBlock(css: string, from: number): number {
  let depth = 1
  let at = from
  while (at < css.length) {
    at = nextEnd(css, at)
    if (css[at] === "{") depth += 1
    if (css[at] === "}") depth -= 1
    at += 1
    if (depth === 0) return at
  }
  return css.length
}

const pixels = (value: string, unit: string) => Number(value) * (unit === "px" ? 1 : 16)

function onScreen(query: string): boolean {
  const asked = query.toLowerCase()
  if (/\bprint\b/.test(asked) && !/\bscreen\b/.test(asked)) return false
  if (/prefers-color-scheme\s*:\s*dark|prefers-contrast\s*:|forced-colors\s*:\s*active|hover\s*:\s*none/.test(asked))
    return false
  if (/prefers-reduced-motion\s*:\s*reduce|orientation\s*:\s*portrait|pointer\s*:\s*coarse/.test(asked)) return false
  const sides = [...asked.matchAll(/(min|max)-(width|height)\s*:\s*([\d.]+)(px|r?em)/g)]
  const compared = [...asked.matchAll(/(width|height)\s*([<>])=?\s*([\d.]+)(px|r?em)/g)]
  return (
    sides.every(([, side, axis, value = "0", unit = "px"]) => {
      const now = axis === "width" ? screen.width : screen.height
      return side === "min" ? now >= pixels(value, unit) : now <= pixels(value, unit)
    }) &&
    compared.every(([, axis, way, value = "0", unit = "px"]) => {
      const now = axis === "width" ? screen.width : screen.height
      return way === ">" ? now >= pixels(value, unit) : now <= pixels(value, unit)
    })
  )
}

const applies = (name: string, asked: string) =>
  name === "@media"
    ? asked.split(",").some(onScreen)
    : name === "@supports"
      ? !/^\s*not\b/i.test(asked)
      : name !== "@starting-style" && name !== "@container"

export function commaList(text: string): readonly string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let at = 0; at < text.length; at += 1) {
    const mark = text[at]
    if (mark === "\\") at += 1
    else if (mark === '"' || mark === "'") at = pastString(text, at) - 1
    else if (mark === "(" || mark === "[") depth += 1
    else if (mark === ")" || mark === "]") depth -= 1
    else if (mark === "," && depth === 0) {
      parts.push(text.slice(start, at).trim())
      start = at + 1
    }
  }
  return [...parts, text.slice(start).trim()].filter((part) => part !== "")
}

const nested = (parents: readonly string[], selector: string) =>
  parents.length === 0
    ? [selector]
    : parents.map((parent) => (selector.includes("&") ? selector.replaceAll("&", parent) : `${parent} ${selector}`))

function declaredIn(text: string): Declared | undefined {
  const colon = text.indexOf(":")
  if (colon === -1) return undefined
  const name = text.slice(0, colon).trim()
  const plain = name.startsWith("--") ? name : name.toLowerCase()
  if (!looks.test(plain) || text.length > longestValue) return undefined
  const important = /!\s*important\s*$/i.test(text)
  return {
    name: plain,
    value: text
      .slice(colon + 1)
      .replace(/!\s*important\s*$/i, "")
      .trim(),
    important,
  }
}

function uncommented(css: string): string {
  const kept: string[] = []
  let at = 0
  while (at < css.length) {
    const start = css.indexOf("/*", at)
    if (start === -1) break
    kept.push(css.slice(at, start))
    const end = css.indexOf("*/", start + 2)
    at = end === -1 ? css.length : end + 2
  }
  return [...kept, css.slice(at)].join(" ")
}

export function sheetOf(raw: string): Sheet {
  const css = uncommented(raw)
  const rules: Rule[] = []
  const layers = new Set<string>()
  const read = (from: number, within: Within): number => {
    const declared: Declared[] = []
    const { selectors, layer, depth } = within
    let at = from
    const land = () => {
      if (declared.length === 0) return
      for (const selector of selectors) if (rules.length < mostRules) rules.push({ selector, layer, declared })
    }
    while (at < css.length) {
      const end = nextEnd(css, at)
      const said = css.slice(at, end).trim()
      const mark = css[end]
      at = end + 1
      if (mark !== "{") {
        const about = said === "" || said.startsWith("@") ? undefined : declaredIn(said)
        if (about !== undefined) declared.push(about)
        if (/^@layer\b/i.test(said)) for (const name of commaList(said.slice(6))) layers.add(name)
        if (mark === "}" && depth > 0) break
        continue
      }
      const [name = ""] = /^@[\w-]+/.exec(said) ?? []
      const rest = said.slice(name.length).trim()
      if (depth >= deepest || (name !== "" && (!carries.test(said) || !applies(name.toLowerCase(), rest)))) {
        at = pastBlock(css, at)
      } else if (name.toLowerCase() === "@layer") {
        const inner = [layer, rest].filter((part) => part !== undefined && part !== "").join(".")
        layers.add(inner)
        at = read(at, { selectors, layer: inner, depth: depth + 1 })
      } else if (name !== "") at = read(at, { selectors, layer, depth: depth + 1 })
      else {
        const own = said.length > longestSelector * mostSelectors ? [] : commaList(said)
        const all = own
          .flatMap((selector) => nested(selectors, selector))
          .filter((selector) => selector.length <= longestSelector)
          .slice(0, mostSelectors)
        at = read(at, { selectors: all, layer, depth: depth + 1 })
      }
    }
    land()
    return at
  }
  read(0, { selectors: [], layer: undefined, depth: 0 })
  return { rules, layers: [...layers] }
}
