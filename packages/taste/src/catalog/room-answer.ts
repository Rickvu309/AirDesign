import { buildSteps, fixedFacts, stepsLeft, stepsOf, unlessSpent } from "../tree/index.js"

type Sent = Readonly<Record<string, unknown>>
export type Room = { readonly w?: number; readonly h?: number }
type Verdict = "clean" | "room" | "other" | "spent"
type Draws = (props: Sent, room: Room, roomy?: boolean) => Verdict

const measureSteps = buildSteps / 2

function cappedDraws(block: string, draw: (props: Sent, room: Room, roomy: boolean) => unknown): Draws {
  const most = Math.min(measureSteps, stepsLeft())
  let spent = 0
  let tries = 0
  return (props, room, roomy = true) => {
    tries += 1
    if (spent > most || tries > fixedFacts.roomTrials) return "spent"
    try {
      const { work, refused } = stepsOf(block, () => draw(props, room, roomy))
      spent += work
      return refused === undefined ? "clean" : refused.field.startsWith("box") ? "room" : "other"
    } catch {
      return "other"
    }
  }
}

function largestClean(length: number, verdict: (count: number) => Verdict): number {
  let clean = 0
  let count = 1
  let missed = 0
  while (count < length && missed < fixedFacts.roomMissesBeforeGivingUp) {
    const said = verdict(count)
    if (said === "spent") return 0
    if (said === "clean") clean = count
    else if (clean > 0) break
    else if (said === "room") missed += 1
    count *= 2
  }
  if (clean === 0) return 0
  let over = Math.min(count, length)
  while (over - clean > 1) {
    const middle = Math.floor((clean + over) / 2)
    const said = verdict(middle)
    if (said === "spent") return 0
    if (said === "clean") clean = middle
    else over = middle
  }
  return clean
}

function longestList(sent: Sent, schema: Sent) {
  return Object.entries(sent)
    .filter(
      (entry): entry is [string, readonly unknown[]] => Object.hasOwn(schema, entry[0]) && Array.isArray(entry[1]),
    )
    .filter(([, list]) => list.length > 1)
    .toSorted(([, left], [, right]) => right.length - left.length)[0]
}

function alongside(value: unknown, length: number, count: number, nested: boolean): unknown {
  if (Array.isArray(value))
    return (nested && value.length === length ? value.slice(0, count) : value).map((each) =>
      alongside(each, length, count, true),
    )
  if (typeof value === "object" && value !== null)
    return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, alongside(each, length, count, true)]))
  return value
}

function trimmed(sent: Sent, key: string, count: number): Sent {
  const length = (sent[key] as readonly unknown[]).length
  return Object.fromEntries(
    Object.entries(sent).map(([name, value]) => [
      name,
      name === key ? (value as readonly unknown[]).slice(0, count) : alongside(value, length, count, false),
    ]),
  )
}

type Box = { readonly w: number; readonly h: number }

function smallestBox(sent: Sent, at: Box, widest: Box, halvings: number, draws: Draws): Box | "none" | undefined {
  for (const h of [...new Set([at.h, widest.h])]) {
    const said = draws(sent, { w: widest.w, h }, false)
    if (said === "spent") return undefined
    if (said !== "clean") continue
    let fails = at.w
    let fits = widest.w
    for (let left = halvings; left > 0 && fits - fails > 1; left -= 1) {
      const middle = Math.round((fits + fails) / 2)
      const tried = draws(sent, { w: middle, h }, false)
      if (tried === "spent") break
      if (tried === "clean") fits = middle
      else fails = middle
    }
    return { w: fits, h }
  }
  return "none"
}

function roomAnswer(
  sent: Sent,
  schema: Sent,
  at: Box,
  widest: Box,
  halvings: number,
  draws: Draws,
): string | undefined {
  const list = longestList(sent, schema)
  const room = { w: at.w, h: at.h }
  const found =
    list === undefined ? 0 : largestClean(list[1].length, (count) => draws(trimmed(sent, list[0], count), room))
  const fits = found
  const box = smallestBox(sent, at, widest, halvings, draws)
  if (list !== undefined && fits > 0 && fits < list[1].length) {
    const [key, items] = list
    const crowded = fits + 1 < items.length && draws(trimmed(sent, key, fits + 1), room, false) === "clean"
    const count = `${String(fits)} of the ${String(items.length)} ${key} fit this box${crowded ? " with clear space between labels" : ""}`
    const split = `split ${key} across blocks of ${String(fits)} or fewer.`
    if (box === undefined) return `${count}: ${split}`
    return box === "none"
      ? `${count}, and no box here fits all ${String(items.length)}: ${split}`
      : `${count}, and a box ${String(box.w)} x ${String(box.h)} px fits all ${String(items.length)} ${key}.`
  }
  if (box === undefined || box === "none") return undefined
  const taller = box.h === at.h ? "" : ` and ${String(box.h)} px tall`
  const shorter = list === undefined ? "Use shorter text" : "Use shorter text or fewer items"
  return `${shorter}, or a box at least ${String(box.w)} px wide${taller}.`
}

type Where = {
  readonly drawn: { readonly w?: number; readonly h?: number } | undefined
  readonly limit: Box
  readonly halvings: number
  readonly draw: (props: Sent, room: Room, roomy: boolean) => unknown
}

const sideOf = (...sides: readonly (number | undefined)[]) =>
  Math.round(sides.find((side) => side !== undefined && side > 0)!)

export function roomOf(block: string, schema: Sent, raw: unknown, room: Room, where: Where): string | undefined {
  const { drawn, limit, halvings, draw } = where
  const at = { w: sideOf(room.w, drawn?.w, limit.w), h: sideOf(room.h, drawn?.h, limit.h) }
  const sent = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Sent) : {}
  const draws = cappedDraws(block, draw)
  return unlessSpent(() => roomAnswer(sent, schema, at, { w: limit.w, h: limit.h }, halvings, draws), undefined)
}
