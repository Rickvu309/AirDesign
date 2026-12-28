import type { SplitPart, TraceCrop } from "./deck-host.js"
import type { SplitLayer } from "./split-groups.js"
import { appWordsIn } from "./split-phone.js"
import { misread, sameWords } from "./split-says.js"
import { hasLetters } from "./split-units.js"

type Spot = { readonly x: number; readonly y: number; readonly scale: number }
type Box = SplitPart["box"]

const half = 0.5
const near = 4
const leastSame = 2
const [nextTo, level] = [0.3, 0.4]

const [rightOf, bottomOf] = [({ x, w }: Box) => x + w, ({ y, h }: Box) => y + h]
const says = (part: SplitPart) => (part.kind === "shape" ? "" : (part.text ?? ""))

function shared(a: Box, b: Box): number {
  const wide = Math.min(rightOf(a), rightOf(b)) - Math.max(a.x, b.x)
  const high = Math.min(bottomOf(a), bottomOf(b)) - Math.max(a.y, b.y)
  return wide <= 0 || high <= 0 ? 0 : (wide * high) / Math.max(1, a.w * a.h)
}

function laidAt(part: SplitPart, from: Spot, to: Spot): SplitPart {
  const by = from.scale / to.scale
  const [x, y] = [(from.x - to.x) / to.scale, (from.y - to.y) / to.scale]
  const box = { x: part.box.x * by + x, y: part.box.y * by + y, w: part.box.w * by, h: part.box.h * by }
  if (part.kind === "picture") return { ...part, box }
  if (part.kind === "words")
    return {
      ...part,
      box,
      size: part.size * by,
      tracking: part.tracking * by,
      pitch: part.pitch * by,
      baseline: part.baseline * by + y,
    }
  const { edge, shade, fill } = part
  const [tl, tr, br, bl] = part.radius
  return {
    ...part,
    box,
    radius: [tl * by, tr * by, br * by, bl * by],
    edge: edge && { ...edge, thick: edge.thick * by },
    shade: shade && { ...shade, blur: shade.blur * by, down: shade.down * by },
    fill:
      fill.kind === "flat"
        ? fill
        : {
            kind: "slope",
            at: slid(fill, [-x / by, -y / by]),
            across: scaled(fill.across, by),
            down: scaled(fill.down, by),
          },
  }
}

type Slope = Extract<Extract<SplitPart, { kind: "shape" }>["fill"], { kind: "slope" }>
type Rgb = Slope["at"]
const scaled = ([r, g, b]: Rgb, by: number): Rgb => [r / by, g / by, b / by]
const slid = ({ at: [r, g, b], across, down }: Slope, [x, y]: readonly [number, number]): Rgb => [
  r + across[0] * x + down[0] * y,
  g + across[1] * x + down[1] * y,
  b + across[2] * x + down[2] * y,
]

function isSameCut(a: SplitPart, b: SplitPart): boolean {
  const close = (one: number, other: number) => Math.abs(one - other) < near
  const [top, bottom] = [close(a.box.y, b.box.y), close(bottomOf(a.box), bottomOf(b.box))]
  return a.kind === b.kind && close(a.box.x, b.box.x) && close(rightOf(a.box), rightOf(b.box)) && (top || bottom)
}

const inside = (box: Box, over: TraceCrop) => {
  const [x, y] = [box.x + box.w / 2, box.y + box.h / 2]
  return x > over.x && x < over.x + over.w && y > over.y && y < over.y + over.h
}

function movedOut(under: readonly SplitPart[], seen: readonly SplitPart[], rest: readonly SplitPart[]) {
  const count = (parts: readonly SplitPart[], text: string) => parts.filter((part) => says(part) === text).length
  const words = under.filter((part) => says(part) !== "")
  const gone = new Set(words.filter((part) => count(seen, says(part)) > count(rest, says(part))))
  const beside = (a: SplitPart, b: SplitPart) => a.box.y < bottomOf(b.box) && bottomOf(a.box) > b.box.y
  const left = under.filter((part) => {
    if (says(part) !== "") return false
    const own = words.filter((each) => beside(part, each))
    return own.length > 0 && own.every((each) => gone.has(each))
  })
  return new Set([...gone, ...left])
}

export function sharesWords(parts: readonly SplitLayer[], message: readonly SplitPart[]): boolean {
  const own = new Set(appWordsIn(message))
  const said = message.map(says).filter((text) => text !== "" && !own.has(text))
  return (
    said.filter((text) => parts.some((part) => part.kind !== "group" && sameWords(says(part), text))).length >=
    leastSame
  )
}

export function isStillUnder(
  old: readonly SplitPart[],
  fresh: readonly SplitPart[],
  over: TraceCrop,
  [from, to]: readonly [Spot, Spot],
): boolean {
  const lined = (parts: readonly SplitPart[]) => parts.filter((part) => hasLetters({ text: says(part) }))
  const [was, now] = [lined(old), lined(fresh.map((part) => laidAt(part, from, to)))]
  if (!was.some(({ box }) => inside(box, over))) return true
  const isNext = ({ box }: SplitPart) => box.y >= bottomOf(over) && box.y < bottomOf(over) + nextTo * over.w
  const isIn = (parts: readonly SplitPart[]) => (part: SplitPart) =>
    parts.some((each) => {
      const [a, b] = [each.box, part.box]
      const isThere = Math.abs(a.x - b.x) < b.h && Math.abs(a.y - b.y) < level * b.h
      return isThere && (sameWords(says(each), says(part)) || misread(says(each), says(part)))
    })
  return was.filter(isNext).every(isIn(now)) && now.filter(isNext).every(isIn(was))
}

export function withUnder(
  fresh: readonly SplitPart[],
  over: TraceCrop,
  old: readonly SplitPart[],
  [from, to]: readonly [Spot, Spot],
): readonly SplitPart[] {
  const page = fresh.find(({ parent }) => parent < 0)!
  const oldPage = old.find(({ parent }) => parent < 0)!
  const laid = old.map((part) => laidAt(part, from, to))
  const by = new Map(laid.map((part) => [part.id, part]))
  const [under, rest] = [true, false].map((isUnder) =>
    laid.filter((part) => part.id !== oldPage.id && inside(part.box, over) === isUnder),
  ) as [SplitPart[], SplitPart[]]
  const seen = fresh.filter((part) => part.id !== page.id)
  const away = movedOut(under, seen, rest)
  const taken = new Set(under.filter((part) => !away.has(part)))
  for (const part of taken)
    for (let up = by.get(part.parent); up !== undefined && up.id !== oldPage.id; up = by.get(up.parent)) taken.add(up)
  const start = Math.max(...fresh.map(({ id }) => id)) + 1
  const ids = new Map([[oldPage.id, page.id]])
  const whole = new Map<number, SplitPart>()
  const added: SplitPart[] = []
  for (const part of laid) {
    if (!taken.has(part)) continue
    const same = seen.find((each) => !whole.has(each.id) && says(each) === says(part) && isSameCut(each, part))
    if (same !== undefined) {
      const isCut = shared(same.box, over) > 0 && same.box.w * same.box.h < part.box.w * part.box.h
      whole.set(same.id, isCut ? ({ ...part, id: same.id, parent: same.parent } as SplitPart) : same)
    }
    ids.set(part.id, same?.id ?? start + part.id)
    if (same === undefined) added.push(part)
  }
  const holders = new Set(laid.map(({ parent }) => parent))
  const leaves = [...taken].filter(({ id }) => !holders.has(id))
  const isPiece = ({ id, box }: SplitPart) =>
    !whole.has(id) &&
    shared(box, { ...over, y: over.y - near, h: over.h + 2 * near }) > 0 &&
    leaves.some((leaf) => shared(box, leaf.box) > half)
  const pieces = new Set(seen.filter(isPiece).map(({ id }) => id))
  const put = added.map(
    (part) => ({ ...part, id: ids.get(part.id)!, parent: ids.get(part.parent) ?? page.id }) as SplitPart,
  )
  const boxes = put.filter((part) => part.kind === "shape" && holders.has(part.id - start))
  const kept = seen
    .filter(({ id }) => !pieces.has(id))
    .map((part) => {
      const own = whole.get(part.id) ?? part
      const up = pieces.has(own.parent) ? page.id : own.parent
      const home = up === page.id ? boxes.findLast((box) => shared(own.box, box.box) > 0.99) : undefined
      return { ...own, parent: home?.id ?? up } as SplitPart
    })
  return [page, ...put, ...kept]
}
