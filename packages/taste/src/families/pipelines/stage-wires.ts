import { protocolWord } from "../labels/index.js"
import type { Kit } from "../../parts/index.js"
import type { keysFor, ZonePart } from "../zones/index.js"
import { type Channel, laneArrow } from "../zones/index.js"
import { quote } from "../../tree/index.js"

export type Refuse = (field: string, note: string) => never
export type Cell = {
  readonly stage: number
  readonly row: number
  readonly slot: number
  readonly part: ZonePart
  readonly frame?: true
}
export type Link = {
  readonly name: string
  readonly from: Cell
  readonly to: Cell
  readonly says: string
  readonly over: string
}
export type Wire = Link & { readonly start: number; readonly end: number }

export function labelIn(
  { says, over }: Pick<Link, "says" | "over">,
  width: number,
  kit: Kit,
  most = kit.number("{sizing.stageLayout.labelLines}"),
): string | undefined {
  const lines: string[] = []
  let line = ""
  for (const word of [...says.split(/\s+/), protocolWord(over)]) {
    const joined = line === "" ? word : `${line} ${word}`
    if (kit.labelSize(joined).w <= width) {
      line = joined
      continue
    }
    if (line === "" || lines.length + 1 === most || kit.labelSize(word).w > width) return undefined
    lines.push(line)
    line = word
  }
  return [...lines, line].join("\n")
}

export const twoWords = "Sends data"

export function longest(fits: (length: number) => boolean, most: number) {
  let length = 0
  while (length < most && fits(length + 1)) length += 1
  return length
}

export function longestWords(text: string, fits: (words: string) => boolean) {
  const words = text.split(/\s+/u)
  const held = (count: number) => fits(words.slice(0, count).join(" "))
  if (words.length < 2 || !held(2)) return 0
  let most = 2
  let over = words.length + 1
  while (over - most > 1) {
    const middle = Math.floor((most + over) / 2)
    if (held(middle)) most = middle
    else over = middle
  }
  return words.slice(0, most).join(" ").length
}

export function laneLimit(
  { name, says, over }: Pick<Link, "name" | "says" | "over">,
  room: number,
  kit: Kit,
  most = kit.number("{sizing.stageLayout.labelLines}"),
): string {
  const fits = (what: string, how: string) => labelIn({ says: what, over: how }, room, kit, most) !== undefined
  const saysRoom = longestWords(says, (words) => fits(words, over))
  if (saysRoom > 0)
    return `shorten ${quote(says)} on ${name} to ${String(saysRoom)} characters or fewer for this lane, in two words or more. Keep how it travels in over`
  const overRoom = longest((length) => fits(twoWords, over.slice(0, length).trim()), over.length)
  if (overRoom === over.length)
    return `shorten ${quote(says)} on ${name} to two words of ${String(twoWords.length)} characters or fewer, such as ${quote(twoWords)}, for this lane`
  return overRoom === 0
    ? `${name} has a ${String(Math.max(0, Math.floor(room)))} px lane, too narrow for a label: give its stages fewer parts or split the flow`
    : `shorten over ${quote(over)} on ${name} to ${String(overRoom)} characters or fewer for this lane, so says keeps two words`
}

export function spread({
  width,
  fixedWidth,
  stages,
  card,
  gutters,
  gutterLimit,
  growth,
}: {
  readonly width: number
  readonly fixedWidth: number
  readonly stages: number
  readonly card: number
  readonly gutters: readonly number[]
  readonly gutterLimit: number
  readonly growth: number
}) {
  const gapAt = (gap: number, scale: number) => Math.min(gutterLimit, gap * scale)
  const fits = (scale: number) =>
    fixedWidth + stages * card * scale + gutters.reduce((sum, gap) => sum + gapAt(gap, scale), 0) <= width
  let lower = 1
  let upper = growth
  if (fits(upper)) lower = upper
  while ((upper - lower) * card >= 1) {
    const middle = (lower + upper) / 2
    if (fits(middle)) lower = middle
    else upper = middle
  }
  return { cardWidth: Math.floor(card * lower), gaps: gutters.map((gap) => Math.floor(gapAt(gap, lower))) }
}

export const level = (from: Cell, to: Cell) =>
  to.stage === from.stage - 1 && to.row === from.row && to.slot === from.slot

export function forwardWires(links: readonly Link[], y: (cell: Cell) => number): readonly Wire[] {
  const sides = (link: Link) => (link.from.stage > link.to.stage ? [link.to, link.from] : [link.from, link.to])
  const port = (link: Link, side: 0 | 1) => {
    const other = side === 0 ? 1 : 0
    const sharing = links
      .filter((each) => sides(each)[side] === sides(link)[side])
      .sort((a, b) => y(sides(a)[other]!) - y(sides(b)[other]!))
    return sharing.length === 1 ? undefined : (sharing.indexOf(link) + 1 / 2) / sharing.length
  }
  return links.map((link) => {
    const back = link.from.stage > link.to.stage
    const start = port(link, back ? 1 : 0)
    const end = port(link, back ? 0 : 1)
    const straight = y(link.from) === y(link.to)
    return {
      ...link,
      start: start ?? (straight ? end : undefined) ?? 1 / 2,
      end: end ?? (straight ? start : undefined) ?? 1 / 2,
    }
  })
}

export function gutterLanes(wires: readonly Wire[], y: (cell: Cell) => number, height: number, refuse: Refuse) {
  const ends = (line: Wire) => [y(line.from) + height * line.start, y(line.to) + height * line.end]
  const between = (at: number, a: number, b: number) => Math.min(a, b) < at && at < Math.max(a, b)
  const mustFollow = (a: Wire, b: Wire) => {
    const [start, end] = ends(a)
    const [before, after] = ends(b)
    return between(end!, before!, after!) || between(before!, start!, end!)
  }
  const remaining = [...wires]
  const ordered: Wire[] = []
  while (remaining.length > 0) {
    const ready = remaining.findIndex((a) => !remaining.some((b) => a !== b && mustFollow(a, b)))
    if (ready === -1)
      refuse("links", `${remaining[0]!.name} crosses another link: reorder the parts in its stages, or split the flow`)
    ordered.push(...remaining.splice(ready, 1))
  }
  return ordered
}

export function returnWires(loops: readonly Link[], x: (cell: Cell, port: number) => number, refuse: Refuse) {
  const port = (link: Link, cell: Cell) => {
    const leaving = loops.filter(({ from }) => from === cell).sort((a, b) => b.to.stage - a.to.stage)
    const entering = loops.filter(({ to }) => to === cell).sort((a, b) => b.from.stage - a.from.stage)
    const ports = [...leaving, ...entering]
    return (ports.indexOf(link) + 1) / (ports.length + 1)
  }
  const returns = loops
    .map((link) => {
      const start = port(link, link.from)
      const end = port(link, link.to)
      return { ...link, start, end, left: x(link.to, end), right: x(link.from, start) }
    })
    .sort((a, b) => a.right - a.left - (b.right - b.left))
  for (const one of returns)
    if (returns.some((other) => one.left < other.left && other.left < one.right && one.right < other.right))
      refuse("links", `${quote(one.name)} would cross another return: split the feedback paths over two slides`)
  return returns
}

export function drawWire(
  wire: Wire,
  keyFor: ReturnType<typeof keysFor>,
  label: string,
  channels: readonly Channel[],
  labelAt: number,
  kit: Kit,
) {
  const across = wire.from.stage > wire.to.stage ? "left" : "right"
  const arrow = kit.part("arrow", {
    name: wire.name,
    from: keyFor(wire.from.part.name),
    to: keyFor(wire.to.part.name),
    direction: channels[0]?.axis === "y" ? "down-down" : across,
    label,
  })
  return laneArrow(arrow, channels, { from: wire.start, to: wire.end, labelAt })
}
