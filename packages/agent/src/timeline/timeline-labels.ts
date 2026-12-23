import { type Label, stop } from "./timeline-input.js"
import { gap, inside, type Item, middle, type Path, type Slots } from "./timeline-slots.js"

export type Place = {
  readonly slot: number
  readonly shelf: number
  readonly x: number
  readonly w: number
  readonly h: number
  readonly stem?: number
}
type Ask = {
  readonly key: string
  readonly label: Label
  readonly lane: number
  readonly anchor: number
  readonly whose: string
  readonly on: { readonly item: Item } | { readonly path: Path }
}
type Link = { readonly key: string; readonly place: Place; readonly before: Link | undefined }
type State = { readonly last: Link | undefined; readonly cost: number }
type Laid = { readonly places: ReadonlyMap<string, Place>; readonly cost: number }
type Offer = { readonly spot: Spot; readonly x: number; readonly extra: number }
type Choice = {
  readonly state: State
  readonly spot: Spot
  readonly x: number
  readonly cost: number
  readonly ends: string
}
type Room = { readonly left: number; readonly right: number }
type Spot = { readonly slot: number; readonly shelf: number; readonly stem?: number }
type Zone = { readonly slot: number; readonly room: Room | undefined; readonly extra: number }
type Side = { readonly slot: number; readonly x: number; readonly extra: number }
type Sought = {
  readonly ask: Ask
  readonly slots: ReadonlySet<number>
  readonly sides: readonly Side[]
  readonly sideShelves: readonly number[]
  readonly zones: readonly Zone[]
  readonly marks: readonly number[]
  readonly reach: number
}

const shelves = [0, 1, 2, 3]
const hair = 0.001
const apart = 24
const kept = 20
const price = { shelf: 14, below: 4, left: 3, right: 1, offCentre: 0.03, over: 10 }

export const itemKey = (id: string) => `item ${id}`
export const pathKey = (at: number) => `message ${String(at)}`

export function fitsInside({ items, paths }: Slots, item: Item): boolean {
  if (item.kind !== "span" || item.label === undefined) return false
  const { w } = item.label
  if (w + 2 * gap > item.right - item.left) return false
  const words = { left: middle(item) - w / 2 - gap, right: middle(item) + w / 2 + gap }
  const marks = items.filter((other) => other.kind === "moment" && other.row === item.row)
  return (
    marks.every((mark) => mark.right <= words.left || mark.left >= words.right) &&
    paths.every((path) => !inside(path, item.row) || path.x <= words.left || path.x >= words.right)
  )
}

function asksOf(slots: Slots): readonly Ask[] {
  const items = slots.items.flatMap((item): readonly Ask[] => {
    const { id, label, lane, when } = item
    if (label === undefined || fitsInside(slots, item)) return []
    return [{ key: itemKey(id), label, lane, anchor: middle(item), whose: `"${id}" at ${when}`, on: { item } }]
  })
  const paths = slots.paths.flatMap((path, at): readonly Ask[] => {
    const { label, x, from, to } = path
    if (label === undefined) return []
    const whose = `the message from "${from.id}" to "${to.id}" at ${String(path.at)}`
    return [{ key: pathKey(at), label, lane: from.lane, anchor: x, whose, on: { path } }]
  })
  return [...items, ...paths].toSorted((a, b) => a.lane - b.lane || a.anchor - b.anchor)
}

function fixedWalls(slots: Slots, slot: number): readonly Room[] {
  const paths = slots.paths.filter((path) => inside(path, slot)).map(({ x }) => ({ left: x, right: x }))
  return [...paths, ...slots.items.filter((item) => item.row === slot)]
}

function wallOf(place: Place, shelf: number): Room | undefined {
  if (place.shelf === shelf) return { left: place.x + gap - apart, right: place.x + place.w + apart - gap }
  if (place.shelf > shelf && place.stem !== undefined) return { left: place.stem, right: place.stem }
  return undefined
}

function stemClear(near: readonly Place[], { slot, shelf, stem }: Spot): boolean {
  if (stem === undefined) return true
  return near.every(
    (place) =>
      place.slot !== slot ||
      ((place.shelf >= shelf || place.x - gap >= stem || stem >= place.x + place.w + gap) &&
        (place.stem === undefined || Math.abs(place.stem - stem) >= gap)),
  )
}

const clear = ({ left, right }: Room, x: number, w: number) => right + gap <= x + hair || left - gap >= x + w - hair

function narrowed(room: Room | undefined, wall: Room, anchor: number): Room | undefined {
  if (room === undefined || (wall.left < anchor && wall.right > anchor)) return undefined
  const left = wall.right <= anchor ? Math.max(room.left, wall.right + gap) : room.left
  const right = wall.left >= anchor ? Math.min(room.right, wall.left - gap) : room.right
  return { left, right }
}

function held(item: Item, w: number, { left, right }: Room): readonly number[] {
  if (right - left < w) return []
  const anchor = middle(item)
  const found = [anchor - w / 2, item.left, item.right - w].map((x) => Math.min(Math.max(x, left), right - w))
  return [...new Set(found)].filter((x) => x <= anchor && anchor <= x + w)
}

function sidesOf(slots: Slots, slot: number, { left, right }: Room, w: number, bounds: Room, costs: readonly number[]) {
  const walls = fixedWalls(slots, slot)
  return [
    { slot, x: right + gap, extra: costs[0]! },
    { slot, x: left - gap - w, extra: costs[1]! },
  ].filter(({ x }) => x >= bounds.left && x + w <= bounds.right && walls.every((wall) => clear(wall, x, w)))
}

const reachOf = ({ anchor, label }: Ask, sides: readonly Side[]) =>
  Math.min(anchor - label.w, ...sides.map(({ x }) => x))

function soughtOf(slots: Slots, ask: Ask, bounds: Room): Sought {
  const { on, label, lane, anchor } = ask
  const marks = slots.items
    .filter((each) => each.lane === lane && each.kind === "moment" && !("item" in on && on.item === each))
    .map(middle)
  if ("path" in on) {
    const { path } = on
    const ends = [path.from, path.to]
      .map((item) => (item.row === path.low ? slots.lanes[item.lane]!.below : slots.lanes[item.lane]!.above))
      .filter((slot) => inside(path, slot))
    const sides = ends.flatMap((slot) =>
      sidesOf(slots, slot, { left: path.x, right: path.x }, label.w, bounds, [0, price.left]),
    )
    return { ask, slots: new Set(ends), sides, sideShelves: shelves, zones: [], marks, reach: reachOf(ask, sides) }
  }
  const { item } = on
  const { above, rows, below } = slots.lanes[item.lane]!
  const touching = [
    ...(item.row === rows[0] ? [{ slot: above, extra: 0 }] : []),
    ...(item.row === rows.at(-1) ? [{ slot: below, extra: price.below }] : []),
  ]
  const zones = touching.map(({ slot, extra }): Zone => {
    const room = fixedWalls(slots, slot).reduce<Room | undefined>((left, wall) => narrowed(left, wall, anchor), bounds)
    return { slot, room, extra }
  })
  const sides = sidesOf(slots, item.row, item, label.w, bounds, [price.right, price.left])
  return {
    ask,
    slots: new Set([item.row, above, below]),
    sides,
    sideShelves: [0],
    zones,
    marks,
    reach: reachOf(ask, sides),
  }
}

function offersOf({ ask, sides, sideShelves, zones }: Sought, near: readonly Place[], spare: number): readonly Offer[] {
  const { w } = ask.label
  const offers: Offer[] = []
  const dear = (shelf: number, extra: number) => shelf * price.shelf + extra > spare + hair
  for (const slot of new Set(sides.map((side) => side.slot)))
    for (const shelf of sideShelves)
      for (const { x, extra } of sides.filter((side) => side.slot === slot)) {
        if (dear(shelf, extra)) continue
        const open = near.every((place) => {
          const wall = place.slot === slot ? wallOf(place, shelf) : undefined
          return wall === undefined || clear(wall, x, w)
        })
        if (open) offers.push({ spot: { slot, shelf }, x, extra })
      }
  if ("path" in ask.on) return offers
  for (const { slot, room, extra } of zones)
    for (const shelf of room === undefined ? [] : shelves) {
      if (dear(shelf, extra)) break
      const spot = { slot, shelf, ...(shelf === 0 ? {} : { stem: ask.anchor }) }
      if (!stemClear(near, spot)) continue
      let left = room
      for (const place of near) {
        const wall = place.slot === slot ? wallOf(place, shelf) : undefined
        if (wall !== undefined) left = narrowed(left, wall, ask.anchor)
      }
      if (left !== undefined) for (const x of held(ask.on.item, w, left)) offers.push({ spot, x, extra })
    }
  return offers
}

const rowOf = ({ slot, shelf }: Spot) => slot * shelves.length + shelf

const spotOf = ({ slot, shelf }: Spot, x: number) => `${String(slot)} ${String(shelf)} ${String(x)}`

function keep(best: Choice[], choice: Choice) {
  const twin = best.findIndex(({ ends }) => ends === choice.ends)
  if (twin >= 0 && best[twin]!.cost <= choice.cost) return
  if (twin >= 0) best.splice(twin, 1)
  const at = best.findIndex(({ cost }) => cost > choice.cost)
  best.splice(at < 0 ? best.length : at, 0, choice)
  if (best.length > kept) best.pop()
}

function extend(state: State, sought: Sought, limit: number, best: Choice[]): boolean {
  const most = best.length === kept ? Math.min(limit, best.at(-1)!.cost) : limit
  if (state.cost >= most) return true
  const { label, anchor } = sought.ask
  const { w, h } = label
  const near: Place[] = []
  const tallest = new Map<number, number>()
  for (let link = state.last; link !== undefined; link = link.before) {
    const { place } = link
    if (!sought.slots.has(place.slot)) continue
    const row = rowOf(place)
    tallest.set(row, Math.max(tallest.get(row) ?? 0, place.h))
    if (place.x + place.w + apart >= sought.reach) near.push(place)
  }
  const before = state.last === undefined ? "" : spotOf(state.last.place, state.last.place.x)
  const offers = offersOf(sought, near, most - state.cost)
  for (const { spot, x, extra } of offers) {
    const off = x <= anchor && anchor <= x + w ? Math.abs(x + w / 2 - anchor) : 0
    const taller = Math.max(0, h - (tallest.get(rowOf(spot)) ?? 0))
    let more = taller + spot.shelf * price.shelf
    for (const mark of sought.marks) if (x < mark && mark < x + w) more += price.over
    const cost = state.cost + (more + off * price.offCentre) + extra
    if (cost >= limit || (best.length === kept && cost >= best.at(-1)!.cost)) continue
    keep(best, { state, spot, x, cost, ends: `${before} ${spotOf(spot, x)}` })
  }
  return offers.length > 0 || best.length > 0
}

function placesOf(last: Link | undefined): ReadonlyMap<string, Place> {
  const links: Link[] = []
  for (let link = last; link !== undefined; link = link.before) links.push(link)
  return new Map(links.toReversed().map(({ key, place }) => [key, place]))
}

export function placeLabels(slots: Slots, bounds: Room, limit: number): readonly Laid[] {
  let states: readonly State[] = [{ last: undefined, cost: 0 }]
  for (const ask of asksOf(slots)) {
    const sought = soughtOf(slots, ask, bounds)
    const best: Choice[] = []
    if (states.filter((state) => extend(state, sought, limit, best)).length === 0)
      stop(
        "label",
        `The label of ${ask.whose} has no free place near its moment. Shorten it or its neighbours, leave one out, or enlarge that stretch with zoom.`,
      )
    if (best.length === 0) return []
    const { w, h } = ask.label
    states = best.map(({ state, spot, x, cost }) => ({
      last: { key: ask.key, place: { ...spot, x, w, h }, before: state.last },
      cost,
    }))
  }
  return states.map(({ last, cost }) => ({ places: placesOf(last), cost }))
}
