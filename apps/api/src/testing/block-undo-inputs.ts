import { bytesOf, limits, TreeRefused, sameValue } from "@airdesign/doom"
import { block, BlockPropertyError, blocks, formats, newDeckTheme, variablesOf } from "@airdesign/taste"

type Props = Readonly<Record<string, unknown>>
type Entry = ReturnType<typeof blocks>[number]
type Request = { readonly props: Props; readonly box: { readonly x: number; readonly y: number; readonly w: number } }

const size = formats[0]!.size
const theme = newDeckTheme
const variables = variablesOf(theme, size)

const axes: Readonly<Record<string, Readonly<Record<string, readonly string[]>>>> = {
  area: { periods: ["series"] },
  "bump-chart": { periods: ["rows"] },
  "column-with-line": { periods: ["columns", "line"] },
  "control-chart": { samples: ["limits"] },
  "diverging-bar": { answers: ["rows"] },
  "dot-plot": { dots: ["rows"] },
  "fan-chart": { periods: ["history"], horizons: ["projection", "bands"] },
  "financial-table": { periods: ["lines"] },
  "heat-map": { columns: ["rows"] },
  "kpi-dashboard": { periods: ["measures"] },
  "kpi-with-trend": { periods: ["series"] },
  line: { periods: ["series"] },
  mekko: { components: ["groups"] },
  radar: { criteria: ["profiles"] },
  "resource-plan": { periods: ["rows"] },
  "small-multiples": { periods: ["series"] },
  "sparkline-table": { periods: ["measures"] },
  "stacked-column": { periods: ["parts"] },
  waffle: { categories: ["waffles"] },
}

const textFields =
  /^(?:title|subtitle|source|body|text|caption|statement|question|answer|detail|description|notes?|quote|summary|code|output|copy|conclusion|recommendation|complication|resolution|situation|message|context|findings?|implication|takeaway|words|explanation|meaning|actions|activities|points|support|reason)$/i
const words = (size: number, separator: string) => `${separator}i`.repeat(Math.floor(size / 2))
const isObject = (value: unknown): value is Props =>
  typeof value === "object" && value !== null && !Array.isArray(value)

function addedItem(value: unknown, at: number): unknown {
  const id = `x${at.toString(36)}`
  if (typeof value === "string") return id
  if (Array.isArray(value) && typeof value[0] === "string") return [id, ...value.slice(1)]
  if (!isObject(value)) return value
  return Object.fromEntries(
    Object.entries(value).map(([key, field]) => [
      key,
      typeof field === "string" &&
      ["id", "name", "label", "role", "title", "company", "goal", "term", "task", "topic", "outcome"].includes(key)
        ? id
        : field,
    ]),
  )
}

const extend = (items: readonly unknown[], count: number, unique = false) =>
  Array.from({ length: count }, (_, at) => {
    if (at < items.length) return items[at]
    const item = items.at(-1)
    return unique ? addedItem(item, at) : item
  })

function extendAligned(value: unknown, previous: number, count: number): unknown {
  if (Array.isArray(value)) {
    if (value.length === previous && value.every((entry) => typeof entry === "number" || entry === null))
      return extend(value, count)
    return value.map((entry) => extendAligned(entry, previous, count))
  }
  if (isObject(value))
    return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, extendAligned(entry, previous, count)]))
  return value
}

function most<T>(low: number, high: number, candidate: (count: number) => T | undefined, near = 0) {
  let best: T | undefined
  let fits = low - 1
  let past = high + 1
  while (past - fits > 1 + fits * near) {
    const doubled = best === undefined ? low : fits * 2
    const at = past > high ? Math.min(high, doubled) : fits + Math.floor((past - fits) / 2)
    const next = candidate(at)
    if (next === undefined) past = at
    else {
      best = next
      fits = at
    }
  }
  return best
}

const nearEnough = 1 / 4
const days = 366
const year = (label: string) => [label, Array.from({ length: days }, (_, index) => index % 64)]
const startProps = (entry: Entry): Props => ({
  ...Object.fromEntries(Object.entries(entry.props).map(([key, prop]) => [key, prop.default])),
  ...(entry.name === "calendar-heat-map" ? { years: [year("2020"), year("2024")] } : {}),
  ...(entry.name === "confusion-matrix"
    ? {
        classes: ["A", "B", "C", "D", "E"],
        counts: Array.from({ length: 5 }, (_, row) => Array.from({ length: 5 }, (_, col) => (row === col ? 9 : 1))),
      }
    : {}),
})

function tableColumns(seed: Props, admit: (props: Props) => Props | undefined) {
  const { rows } = seed
  if (!Array.isArray(rows) || rows.length < 2) return seed
  const [first] = rows
  if (
    !Array.isArray(first) ||
    !rows.every((row) => Array.isArray(row) && row.every((cell) => typeof cell === "string"))
  )
    return seed
  return (
    most(first.length + 1, 24, (count) =>
      admit({
        ...seed,
        rows: rows.map((row, at) => extend(row, count, at === 0)),
      }),
    ) ?? seed
  )
}

function expand(entry: Entry, seed: Props, admit: (props: Props) => Props | undefined) {
  let props = seed
  for (const [field, value] of Object.entries(seed)) {
    if (!Array.isArray(value) || value.length === 0) continue
    if ((entry.name === "calendar-heat-map" && field === "years") || entry.name === "confusion-matrix") continue
    const aligned = axes[entry.name]?.[field] ?? []
    const references = field === "named" && (props.items ?? props.sites)
    const names = Array.isArray(references)
      ? references.flatMap((item) =>
          Array.isArray(item) && typeof item[0] === "string" && !value.includes(item[0]) ? [item[0]] : [],
        )
      : []
    const result = most(value.length + 1, limits.elements, (count) => {
      if (names.length > 0)
        return count <= value.length + names.length
          ? admit({ ...props, [field]: [...value, ...names.slice(0, count - value.length)] })
          : undefined
      const next = Object.fromEntries(aligned.map((key) => [key, extendAligned(props[key], value.length, count)]))
      for (const unique of [true, false]) {
        const candidate = admit({ ...props, ...next, [field]: extend(value, count, unique) })
        if (candidate !== undefined) return candidate
      }
    })
    props = result ?? props
  }
  return props
}

function padded(value: unknown, added: number, text: boolean): unknown {
  if (typeof value === "string")
    return text ? (value + words(added, value.includes("\n") ? "\n" : " ")).trimStart() : value
  if (Array.isArray(value)) return value.map((entry) => padded(entry, added, text))
  if (isObject(value))
    return Object.fromEntries(
      Object.entries(value).map(([field, entry]) => [field, padded(entry, added, textFields.test(field))]),
    )
  return value
}

function expandedText(props: Props, admit: (props: Props) => Props | undefined) {
  let next = props
  for (const [field, value] of Object.entries(props)) {
    const text = textFields.test(field)
    if (sameValue(padded(value, 2, text), value)) continue
    const admitted = most(
      2,
      limits.valueBytes,
      (added) => {
        const longer = padded(value, added, text)
        const candidate = { ...next, [field]: longer }
        return bytesOf(JSON.stringify(candidate)) >= limits.row ? undefined : admit(candidate)
      },
      nearEnough,
    )
    next = admitted ?? next
  }
  return next
}

export function blockUndoInputs(entry: Entry): readonly Request[] {
  const whole = entry.fills === "slide"
  const wide = {
    x: whole ? 0 : Number(variables["layout.margin.side"]),
    y: 0,
    w: whole ? size.w : Number(variables["layout.region.body.w"]),
  }
  const seed = startProps(entry)
  let box = wide
  const admit = (props: Props) => {
    try {
      block(entry.name, props, { theme, size, room: box })
      return props
    } catch (error) {
      if (error instanceof BlockPropertyError || error instanceof TreeRefused) return undefined
      if (error instanceof Error && error.message.endsWith(": give each child a unique name")) return undefined
      throw error
    }
  }
  if (admit(seed) === undefined) box = { ...wide, w: entry.minimum.w }
  if (admit(seed) === undefined) throw new Error(`${entry.name}: the input fixture must fit`)
  const broad = tableColumns(seed, admit)
  const tall = expand(entry, seed, admit)
  const counted = broad === seed ? tall : expand(entry, broad, admit)
  const candidates = new Set([...(tall === counted ? [] : [tall]), expandedText(counted, admit)])
  return [...candidates].map((props) => ({ props, box }))
}
