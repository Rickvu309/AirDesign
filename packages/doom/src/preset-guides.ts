export type GuideRule = { readonly adjusts: readonly string[]; readonly guides: readonly string[] }

const radians = Math.PI / 10_800_000
const divide = (x: number, y: number) => (y === 0 ? 0 : x / y)
const formulas: Readonly<Record<string, (x: number, y: number, z: number) => number>> = {
  val: (x) => x,
  "*/": (x, y, z) => divide(x * y, z),
  "+-": (x, y, z) => x + y - z,
  "+/": (x, y, z) => divide(x + y, z),
  "?:": (x, y, z) => (x > 0 ? y : z),
  pin: (x, y, z) => Math.max(x, Math.min(y, z)),
  abs: Math.abs,
  min: (x, y) => Math.min(x, y),
  max: (x, y) => Math.max(x, y),
  sqrt: Math.sqrt,
  mod: Math.hypot,
  sin: (x, y) => x * Math.sin(y * radians),
  cos: (x, y) => x * Math.cos(y * radians),
  tan: (x, y) => x * Math.tan(y * radians),
  at2: (x, y) => Math.atan2(y, x) / radians,
  cat2: (x, y, z) => x * Math.cos(Math.atan2(z, y)),
  sat2: (x, y, z) => x * Math.sin(Math.atan2(z, y)),
}

const circleDivisors = new Map<string, number>()
for (const divisor of [2, 4, 8]) {
  for (const multiple of [1, 3, 5, 7]) {
    circleDivisors.set(`${multiple === 1 ? "" : multiple}cd${divisor}`, (21_600_000 * multiple) / divisor)
  }
}

const dimensionDivisors = new Set([2, 3, 4, 5, 6, 8, 10, 12, 16, 32])

type ParsedGuide = {
  readonly name: string
  readonly operator: string
  readonly a: string
  readonly b: string
  readonly c: string
}

type ParsedRule = {
  readonly adjusts: readonly ParsedGuide[]
  readonly guides: readonly ParsedGuide[]
}

const parsedRules = new WeakMap<GuideRule, ParsedRule>()

function parseList(list: readonly string[]): readonly ParsedGuide[] {
  return list.map((definition) => {
    const [name = "", operator = "", a = "0", b = "0", c = "0"] = definition.trim().split(/\s+/)
    return { name, operator, a, b, c }
  })
}

function parseRule(rule: GuideRule): ParsedRule {
  let parsed = parsedRules.get(rule)
  if (parsed === undefined) {
    parsed = { adjusts: parseList(rule.adjusts), guides: parseList(rule.guides) }
    parsedRules.set(rule, parsed)
  }
  return parsed
}

function builtinValue(token: string, w: number, h: number, ss: number, ls: number): number | undefined {
  switch (token) {
    case "w":
    case "r":
      return w
    case "h":
    case "b":
      return h
    case "l":
    case "t":
      return 0
    case "hc":
      return w / 2
    case "vc":
      return h / 2
    case "ss":
      return ss
    case "ls":
      return ls
  }
  const circle = circleDivisors.get(token)
  if (circle !== undefined) return circle
  if (token.startsWith("wd")) {
    const d = Number(token.slice(2))
    if (dimensionDivisors.has(d)) return w / d
  } else if (token.startsWith("hd")) {
    const d = Number(token.slice(2))
    if (dimensionDivisors.has(d)) return h / d
  } else if (token.startsWith("ssd")) {
    const d = Number(token.slice(3))
    if (dimensionDivisors.has(d)) return ss / d
  }
  return undefined
}

export function presetGuides(
  rule: GuideRule,
  w: number,
  h: number,
  adjusts: Readonly<Record<string, number>>,
): (token: string) => number {
  const ss = Math.min(w, h)
  const ls = Math.max(w, h)
  if (rule.adjusts.length === 0 && rule.guides.length === 0) {
    return (token: string): number => {
      const base = builtinValue(token, w, h, ss, ls)
      if (base !== undefined) return base
      const number = Number(token)
      if (!Number.isFinite(number)) throw new Error(`preset guide ${token}`)
      return number
    }
  }
  const values = new Map<string, number>()
  const value = (token: string): number => {
    const found = values.get(token)
    if (found !== undefined) return found
    const base = builtinValue(token, w, h, ss, ls)
    if (base !== undefined) return base
    const number = Number(token)
    if (!Number.isFinite(number)) throw new Error(`preset guide ${token}`)
    return number
  }
  const evaluate = ({ name, operator, a, b, c }: ParsedGuide, adjusted: boolean) => {
    const formula = formulas[operator]
    if (formula === undefined) throw new Error(`preset formula ${operator}`)
    const override = adjusted ? adjusts[name] : undefined
    const number =
      override !== undefined && Number.isFinite(override) ? override : formula(value(a), value(b), value(c))
    values.set(name, number)
  }
  const parsed = parseRule(rule)
  for (const guide of parsed.adjusts) evaluate(guide, true)
  for (const guide of parsed.guides) evaluate(guide, false)
  return value
}
