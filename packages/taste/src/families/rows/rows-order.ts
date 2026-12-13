import type { Box } from "@airdesign/doom"
import { counts, quote } from "../../tree/index.js"
import { cutAdvice, type Raw, type Verdict } from "./block-cuts.js"
import type { NoGutter } from "./rows-gutter.js"
import { twoWords } from "../pipelines/index.js"

type Rect = Pick<Box, "x" | "y" | "w" | "h">
type Entry = Readonly<Record<string, unknown>>

export const reorderable = new WeakMap<Error, "gutter" | "label">()

const { attempts, fullSearch } = counts({ attempts: 800, fullSearch: 6 })

function crosses(from: Rect, to: Rect, box: Rect) {
  const [x0, y0] = [from.x + from.w / 2, from.y + from.h / 2]
  const [dx, dy] = [to.x + to.w / 2 - x0, to.y + to.h / 2 - y0]
  let [low, high] = [0, 1]
  for (const [start, delta, min, size] of [
    [x0, dx, box.x, box.w],
    [y0, dy, box.y, box.h],
  ] as const) {
    if (delta === 0) {
      if (start <= min || start >= min + size) return false
      continue
    }
    const [near, far] = [(min - start) / delta, (min + size - start) / delta]
    low = Math.max(low, Math.min(near, far))
    high = Math.min(high, Math.max(near, far))
  }
  return low < high
}

export function gutterLead(
  { from, to, cards }: Pick<NoGutter, "from" | "to" | "cards">,
  links: readonly { readonly from: string; readonly to: string }[],
): string {
  const skips = links.flatMap((link) => {
    const [start, end] = [cards.get(link.from.trim()), cards.get(link.to.trim())]
    if (start === undefined || end === undefined) return []
    const jumped = [...cards]
      .filter(([name, box]) => name !== link.from.trim() && name !== link.to.trim() && crosses(start, end, box))
      .map(([name]) => name)
    return jumped.length === 0 ? [] : [`${link.from.trim()} to ${link.to.trim()} skips ${jumped.join(" and ")}`]
  })
  return `there is no clear gutter for ${quote(`${from} to ${to}`)}${skips.length === 0 ? "" : `: ${skips.join("; ")}`}`
}

function orders(count: number): readonly (readonly number[])[] {
  const same = Array.from({ length: count }, (_, at) => at)
  const swap = (order: readonly number[], a: number, b: number) => {
    const next = [...order]
    next[a] = order[b]!
    next[b] = order[a]!
    return next
  }
  const once = same.flatMap((a) => same.slice(a + 1).map((b) => swap(same, a, b)))
  const twice = once.flatMap((order) => same.flatMap((a) => same.slice(a + 1).map((b) => swap(order, a, b))))
  const whole = (order: readonly number[]): (readonly number[])[] =>
    order.length <= 1
      ? [order]
      : order.flatMap((each, at) => whole(order.filter((_, rest) => rest !== at)).map((tail) => [each, ...tail]))
  const seen = new Set<string>([same.join()])
  const moved = (order: readonly number[]) => order.filter((each, at) => each !== at).length
  const found = [...once, ...twice, ...(count <= fullSearch ? whole(same) : [])].filter((order) => {
    const key = order.join()
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })
  return found.toSorted((a, b) => moved(a) - moved(b)).slice(0, attempts)
}

const isEntry = (value: unknown): value is Entry => typeof value === "object" && value !== null && !Array.isArray(value)
const nameOf = (entry: Entry) => (typeof entry.name === "string" ? entry.name.trim() : "")

export function orderAdvice(
  raw: unknown,
  verdict: (props: Raw) => Verdict,
  cutVerdict: (props: Raw) => Verdict,
): string | undefined {
  if (!isEntry(raw) || !Array.isArray(raw.elements) || !Array.isArray(raw.zones)) return undefined
  const elements = raw.elements as readonly unknown[]
  if (!elements.every(isEntry)) return undefined
  const inside = new Set(raw.zones.filter(isEntry).map(nameOf))
  const slots = elements.flatMap((entry, at) =>
    inside.has(typeof entry.layer === "string" ? entry.layer.trim() : "") ? [at] : [],
  )
  const arranged = (order: readonly number[]) => {
    const next = [...elements]
    for (const [at, from] of order.entries()) next[slots[at]!] = elements[slots[from]!]!
    return { ...raw, elements: next }
  }
  let tall: { readonly props: Raw; readonly names: string } | undefined
  for (const order of orders(slots.length)) {
    const props = arranged(order)
    const said = verdict(props)
    if (said === "invalid") continue
    const names = (props.elements as readonly Entry[]).map(nameOf).join(", ")
    if (said === "fits") return `List elements in this order, keeping every link: ${names}`
    tall ??= { props, names }
  }
  if (tall === undefined) return undefined
  const cut = cutAdvice(tall.props, cutVerdict)
  return `List elements in this order, keeping every link: ${tall.names}${cut === undefined ? "" : `. That order is a little too tall: ${cut}`}`
}

export function dropAdvice(raw: unknown, verdict: (props: Raw) => Verdict, first: string): string | undefined {
  if (!isEntry(raw) || !Array.isArray(raw.links) || !raw.links.every(isEntry)) return undefined
  const links = raw.links as readonly Entry[]
  const label = (link: Entry) => `${String(link.from).trim()} to ${String(link.to).trim()}`
  const tries = [...links].sort((a, b) => Number(label(b) === first) - Number(label(a) === first))
  const gone = tries.find((link) => verdict({ ...raw, links: links.filter((each) => each !== link) }) !== "invalid")
  return gone === undefined ? undefined : `drop the link ${label(gone)}`
}

export function shortLabels(raw: unknown): { readonly props: unknown; readonly longs: readonly string[] } {
  if (!isEntry(raw) || !Array.isArray(raw.links)) return { props: raw, longs: [] }
  const long = (link: unknown): link is Entry =>
    isEntry(link) && typeof link.says === "string" && link.says.trim().length > twoWords.length
  const links = (raw.links as readonly unknown[]).map((link) => (long(link) ? { ...link, says: twoWords } : link))
  const longs = (raw.links as readonly unknown[])
    .filter(long)
    .map((link) => `${String(link.from)} to ${String(link.to)}`)
  return { props: { ...raw, links }, longs }
}
