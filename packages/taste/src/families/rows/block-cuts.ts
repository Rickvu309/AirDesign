import { counts } from "../../tree/index.js"

export type Raw = Readonly<Record<string, unknown>>
type Cut = {
  readonly say: string
  readonly apply: (raw: Raw) => Raw
  readonly group?: { readonly phrase: string; readonly label: string }
}
type Entry = Readonly<Record<string, unknown>>

const reserved: ReadonlySet<string> = new Set(["title", "finding"])
const { headlineWords, steps, kept } = counts({ headlineWords: 4, steps: 4, kept: 2 })
export const { cutCalls, orderCalls, nearMiss } = counts({ cutCalls: 24, orderCalls: 4, nearMiss: 15 })

const isEntry = (value: unknown): value is Entry => typeof value === "object" && value !== null && !Array.isArray(value)
const words = (text: string) => text.trim().split(/\s+/u).filter(Boolean)
const text = (value: unknown) => (typeof value === "string" ? value : "")

function listsOf(raw: Raw): readonly (readonly [string, readonly Entry[]])[] {
  return Object.entries(raw).flatMap(([key, value]) =>
    Array.isArray(value) && value.length > 0 && value.every(isEntry) ? [[key, value as readonly Entry[]] as const] : [],
  )
}

const labelOf = (entry: Entry) => text(entry.name).trim() || `${text(entry.from).trim()} to ${text(entry.to).trim()}`

function edit(raw: Raw, key: string, change: (list: readonly Entry[]) => readonly Entry[]): Raw {
  return { ...raw, [key]: change(raw[key] as readonly Entry[]) }
}

function shortened(raw: Raw): Cut[] {
  return listsOf(raw).flatMap(([key, list]) =>
    list.flatMap((entry, at) =>
      (["does", "says"] as const).flatMap((field) =>
        words(text(entry[field])).length > kept
          ? [
              {
                say: `cut ${field} on ${labelOf(entry)} to two words or fewer`,
                group: { phrase: `cut ${field} to two words or fewer on`, label: labelOf(entry) },
                apply: (now: Raw) =>
                  edit(now, key, (each) =>
                    each.map((item, index) =>
                      index === at ? { ...item, [field]: words(text(item[field])).slice(0, kept).join(" ") } : item,
                    ),
                  ),
              },
            ]
          : [],
      ),
    ),
  )
}

function blanked(raw: Raw): Cut[] {
  return listsOf(raw).flatMap(([key, list]) =>
    list.flatMap((entry, at) =>
      text(entry.does).trim() === ""
        ? []
        : [
            {
              say: `leave does empty on ${labelOf(entry)}`,
              group: { phrase: "leave does empty on", label: labelOf(entry) },
              apply: (now: Raw) =>
                edit(now, key, (each) => each.map((item, index) => (index === at ? { ...item, does: "" } : item))),
            },
          ],
    ),
  )
}

function added(raw: Raw): Cut[] {
  return listsOf(raw).flatMap(([key, list]) =>
    list.flatMap((entry, at) =>
      typeof entry.does === "string" && entry.does.trim() === ""
        ? [
            {
              say: `give ${labelOf(entry)} a does line of two words`,
              group: { phrase: "give a does line of two words to", label: labelOf(entry) },
              apply: (now: Raw) =>
                edit(now, key, (each) =>
                  each.map((item, index) => (index === at ? { ...item, does: "Handles requests" } : item)),
                ),
            },
          ]
        : [],
    ),
  )
}

function merged(raw: Raw): Cut[] {
  return listsOf(raw).flatMap(([key, list]) => {
    if (!list.every((entry) => typeof entry.layer === "string")) return []
    const layers = [...new Set(list.map((entry) => text(entry.layer).trim()))]
    return layers.slice(1).flatMap((layer, at) => {
      const before = layers[at]!
      const moved = list.filter((entry) => text(entry.layer).trim() === layer).map(labelOf)
      return before === "" || layer === ""
        ? []
        : [
            {
              say: `put ${moved.join(" and ")} in layer ${before} instead of ${layer}`,
              apply: (now: Raw) =>
                edit(now, key, (each) =>
                  each.map((entry) => (text(entry.layer).trim() === layer ? { ...entry, layer: before } : entry)),
                ),
            },
          ]
    })
  })
}

function unmarked(raw: Raw): Cut[] {
  return listsOf(raw).flatMap(([key, list]) =>
    list.some((entry) => text(entry.icon) !== "")
      ? [
          {
            say: `leave icon empty on ${key}`,
            apply: (now: Raw) =>
              edit(now, key, (each) => each.map((entry) => ("icon" in entry ? { ...entry, icon: "" } : entry))),
          },
        ]
      : [],
  )
}

function dropped(raw: Raw): Cut[] {
  return listsOf(raw).flatMap(([key, list]) =>
    list.flatMap((entry, at) => {
      const name = text(entry.name).trim()
      const rest = JSON.stringify(Object.entries(raw).map(([other, value]) => (other === key ? null : value)))
      const inside = JSON.stringify(list.filter((_, index) => index !== at))
      return name === "" || rest.includes(JSON.stringify(name)) || inside.includes(JSON.stringify(name))
        ? []
        : [
            {
              say: `drop ${name}`,
              apply: (now: Raw) => edit(now, key, (each) => each.filter((item) => text(item.name).trim() !== name)),
            },
          ]
    }),
  )
}

function briefer(raw: Raw): Cut[] {
  return Object.entries(raw).flatMap(([key, value]) =>
    !reserved.has(key) && typeof value === "string" && words(value).length > kept
      ? [
          {
            say: `cut ${key} to two words or fewer`,
            apply: (now: Raw) => ({ ...now, [key]: words(text(now[key])).slice(0, kept).join(" ") }),
          },
        ]
      : [],
  )
}

function emptied(raw: Raw): Cut[] {
  return Object.entries(raw).flatMap(([key, value]) =>
    !reserved.has(key) && typeof value === "string" && value.trim() !== ""
      ? [{ say: `leave ${key} empty`, apply: (now: Raw) => ({ ...now, [key]: "" }) }]
      : [],
  )
}

function headline(raw: Raw): Cut[] {
  const finding = text(raw.finding)
  return words(finding).length > headlineWords
    ? [
        {
          say: `cut finding to ${String(headlineWords)} words or fewer`,
          apply: (now) => ({ ...now, finding: words(text(now.finding)).slice(0, headlineWords).join(" ") }),
        },
      ]
    : []
}

function titled(raw: Raw): Cut[] {
  return text(raw.title).trim() === ""
    ? []
    : [
        {
          say: `set title to "" when the slide's own title states the finding`,
          apply: (now) => ({ ...now, title: "" }),
        },
      ]
}

export type Verdict = "fits" | "tall" | "invalid"

export function budgeted(verdict: (props: Raw) => Verdict, calls: number): (props: Raw) => Verdict {
  let left = calls
  const seen = new Map<string, Verdict>()
  return (props) => {
    const key = JSON.stringify(props)
    const known = seen.get(key)
    if (known !== undefined) return known
    if (left <= 0) return "invalid"
    left -= 1
    const said = verdict(props)
    seen.set(key, said)
    return said
  }
}

export function cutAdvice(raw: unknown, verdict: (props: Raw) => Verdict, crowded = false): string | undefined {
  if (!isEntry(raw)) return undefined
  const fits = (props: Raw) => verdict(props) === "fits"
  const through = (list: readonly Cut[]) => list.reduce<Raw>((now, cut) => cut.apply(now), raw)
  const tiers = [
    titled(raw),
    unmarked(raw),
    emptied(raw),
    blanked(raw),
    shortened(raw),
    briefer(raw),
    headline(raw),
    ...(crowded ? [added(raw)] : []),
    merged(raw),
    dropped(raw),
  ]
  const taken: Cut[] = []
  for (const tier of tiers) {
    for (const cut of tier) {
      if (verdict(cut.apply(through(taken))) !== "invalid") taken.push(cut)
      if (fits(through(taken))) break
    }
    if (fits(through(taken))) break
  }
  if (!fits(through(taken))) return undefined
  let needed = taken
  for (const cut of taken.toReversed()) {
    const without = needed.filter((other) => other !== cut)
    if (fits(through(without))) needed = without
  }
  const grouped = needed.filter((cut) => cut.group !== undefined)
  const phrases = [
    ...[...new Set(grouped.map((cut) => cut.group!.phrase))].map(
      (phrase) =>
        `${phrase} ${grouped
          .filter((cut) => cut.group!.phrase === phrase)
          .map((cut) => cut.group!.label)
          .join(", ")}`,
    ),
    ...needed.filter((cut) => cut.group === undefined).map(({ say }) => say),
  ]
  return phrases.length === 0 || phrases.length > steps ? undefined : phrases.join(", and ")
}
