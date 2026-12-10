import { sameValue } from "../model/index.js"

type Fields = Readonly<Record<string, unknown>>
type Rename = readonly [was: string, wanted: string]

const isFields = (value: unknown): value is Fields => typeof value === "object" && value !== null

const entriesOf = (value: unknown): readonly (readonly [string, unknown])[] =>
  isFields(value) ? Object.entries(value) : []

function alike(was: unknown, wanted: unknown): number {
  if (sameValue(was, wanted)) return Number.MAX_SAFE_INTEGER
  if (!isFields(wanted)) return 0
  const fields = entriesOf(was)
  return fields.filter(([key, old]) => old !== "" && old !== null && sameValue(old, wanted[key])).length
}

function bestBy<T>(items: readonly T[], score: (item: T) => number): T | undefined {
  let best: T | undefined
  let value = 0
  for (const item of items) {
    const points = score(item)
    if (points > value) {
      best = item
      value = points
    } else if (points === value) best = undefined
  }
  return best
}

function itemPairs(base: readonly unknown[], next: readonly unknown[]): readonly (readonly [unknown, unknown])[] {
  const remaining = base.map((item) => ({ item }))
  const available = next.map((item) => ({ item }))
  const paired: [unknown, unknown][] = []
  const match = (score: (was: unknown, wanted: unknown) => number) => {
    for (const old of remaining.slice()) {
      const peer = bestBy(available, ({ item }) => score(old.item, item))
      if (peer === undefined || bestBy(remaining, ({ item }) => score(item, peer.item)) !== old) continue
      paired.push([old.item, peer.item])
      remaining.splice(remaining.indexOf(old), 1)
      available.splice(available.indexOf(peer), 1)
    }
  }
  match((was, wanted) => Number(sameValue(was, wanted)))
  match(alike)
  if (base.length === next.length && remaining.length === 1 && available.length === 1) {
    const [was] = remaining
    const [wanted] = available
    if (was !== undefined && wanted !== undefined && onlyLabelChanged(was.item, wanted.item))
      paired.push([was.item, wanted.item])
  }
  return paired
}

function onlyLabelChanged(was: unknown, wanted: unknown): boolean {
  if (typeof was === "string" && typeof wanted === "string") return true
  const fields = entriesOf(was)
  if (fields.length !== entriesOf(wanted).length || !isFields(wanted)) return false
  const changed = fields.filter(([key, value]) => !sameValue(value, wanted[key]))
  return changed.length === 1 && typeof changed[0]?.[1] === "string" && typeof wanted[changed[0][0]] === "string"
}

export function labelRenamed(base: unknown, next: unknown): readonly Rename[] {
  const names = new Map<string, Set<string>>()
  function read(was: unknown, wanted: unknown): void {
    if (sameValue(was, wanted)) return
    if (typeof was === "string" && typeof wanted === "string") {
      const old = was.replace(/\s+/gu, " ").trim()
      const updated = wanted.replace(/\s+/gu, " ").trim()
      if (old === "" || updated === "" || old === updated) return
      const seen = names.get(old) ?? new Set<string>()
      seen.add(updated)
      names.set(old, seen)
    } else if (Array.isArray(was) && Array.isArray(wanted)) {
      for (const [old, peer] of itemPairs(was, wanted)) read(old, peer)
    } else if (isFields(was) && isFields(wanted) && !Array.isArray(was) && !Array.isArray(wanted)) {
      for (const [key, old] of Object.entries(was)) read(old, wanted[key])
    }
  }
  if (isFields(next)) {
    for (const [key, value] of entriesOf(base)) read(value, next[key])
  }
  return [...names].flatMap(([was, wanted]) => (wanted.size === 1 ? [[was, [...wanted][0]!] as const] : []))
}

const wordChar = /^[\p{L}\p{N}]$/u

const high = (code: number) => code >= 0xd800 && code <= 0xdbff

const low = (code: number) => code >= 0xdc00 && code <= 0xdfff

const splitsPair = (text: string, at: number) => high(text.charCodeAt(at - 1)) && low(text.charCodeAt(at))

const pointBefore = (text: string, at: number) => text.slice(splitsPair(text, at - 1) ? at - 2 : at - 1, at)

const pointAt = (text: string, at: number) => String.fromCodePoint(text.codePointAt(at)!)

const wordBefore = (text: string, at: number) => at > 0 && wordChar.test(pointBefore(text, at))

const wordAt = (text: string, at: number) => at < text.length && wordChar.test(pointAt(text, at))

export function renamedBy(renames: readonly Rename[]): (name: string) => string {
  if (renames.length === 0) return (name) => name
  const pairs = new Map(renames)
  const labels = [...pairs.keys()].filter((label) => label !== "").sort((a, b) => b.length - a.length)
  return (name) => {
    let out = ""
    let at = 0
    while (at < name.length) {
      const label = wordBefore(name, at)
        ? undefined
        : labels.find(
            (each) =>
              name.startsWith(each, at) && !splitsPair(name, at + each.length) && !wordAt(name, at + each.length),
          )
      if (label !== undefined) {
        out += pairs.get(label)!
        at += label.length
        continue
      }
      const point = pointAt(name, at)
      out += point
      at += point.length
    }
    return out
  }
}
