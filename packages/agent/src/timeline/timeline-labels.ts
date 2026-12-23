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
type State = { readonly places: ReadonlyMap<string, Place>; readonly cost: number }
type Offer = { readonly spot: Spot; readonly x: number; readonly extra: number }
type Choice = { readonly state: State; readonly key: string; readonly place: Place; readonly cost: number }
type Room = { readonly left: number; readonly right: number }
type Spot = { readonly slot: number; readonly shelf: number; readonly stem?: number }

const shelves = [0, 1, 2, 3]
const hair = 0.001
const apart = 24
const kept = 40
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

function walls(slots: Slots, places: ReadonlyMap<string, Place>, { slot, shelf }: Spot): Room[] {
  const found: Room[] = []
  for (const path of slots.paths) if (inside(path, slot)) found.push({ left: path.x, right: path.x })
  for (const place of places.values()) {
    if (place.slot !== slot) continue
    if (place.shelf === shelf) found.push({ left: place.x + gap - apart, right: place.x + place.w + apart - gap })
    if (place.shelf > shelf && place.stem !== undefined) found.push({ left: place.stem, right: place.stem })
  }
  for (const item of slots.items) if (item.row === slot) found.push(item)
  return found
}

function stemClear(places: ReadonlyMap<string, Place>, { slot, shelf, stem }: Spot): boolean {
  if (stem === undefined) return true
  for (const place of places.values()) {
    if (place.slot !== slot) continue
    if (place.shelf < shelf && place.x - gap < stem && stem < place.x + place.w + gap) return false
    if (place.stem !== undefined && Math.abs(place.stem - stem) < gap) return false
  }
  return true
}

function beside(
  room: readonly Room[],
  { left, right }: Room,
  w: number,
  bounds: Room,
  costs: readonly [number, number],
) {
  const clear = (x: number) =>
    x >= bounds.left &&
    x + w <= bounds.right &&
    room.every((wall) => wall.right + gap <= x + hair || wall.left - gap >= x + w - hair)
  return [
    { x: right + gap, extra: costs[0] },
    { x: left - gap - w, extra: costs[1] },
  ].filter(({ x }) => clear(x))
}

function holding(room: readonly Room[], item: Item, w: number, bounds: Room): readonly number[] {
  const anchor = middle(item)
  let { left, right } = bounds
  for (const wall of room) {
    if (wall.left < anchor && wall.right > anchor) return []
    if (wall.right <= anchor) left = Math.max(left, wall.right + gap)
    if (wall.left >= anchor) right = Math.min(right, wall.left - gap)
  }
  if (right - left < w) return []
  const held = [anchor - w / 2, item.left, item.right - w].map((x) => Math.min(Math.max(x, left), right - w))
  return [...new Set(held)].filter((x) => x <= anchor && anchor <= x + w)
}

function pathOffers(slots: Slots, { places }: State, path: Path, w: number, bounds: Room): readonly Offer[] {
  const zone = (item: Item) => {
    const { above, below } = slots.lanes[item.lane]!
    return item.row === path.low ? below : above
  }
  return [path.from, path.to]
    .map(zone)
    .filter((slot) => inside(path, slot))
    .flatMap((slot) =>
      shelves.flatMap((shelf) => {
        const spot = { slot, shelf }
        const sides = { left: path.x, right: path.x }
        const found = beside(walls(slots, places, spot), sides, w, bounds, [0, price.left])
        return found.map((each) => ({ spot, ...each }))
      }),
    )
}

function itemOffers(slots: Slots, { places }: State, item: Item, w: number, bounds: Room): readonly Offer[] {
  const { above, rows, below } = slots.lanes[item.lane]!
  const row = { slot: item.row, shelf: 0 }
  const offers: Offer[] = beside(walls(slots, places, row), item, w, bounds, [price.right, price.left]).map((each) => ({
    spot: row,
    ...each,
  }))
  const zones = [
    { slot: above, touching: item.row === rows[0], extra: 0 },
    { slot: below, touching: item.row === rows.at(-1), extra: price.below },
  ]
  for (const { slot, extra } of zones.filter(({ touching }) => touching))
    for (const shelf of shelves) {
      const spot = { slot, shelf, ...(shelf === 0 ? {} : { stem: middle(item) }) }
      if (stemClear(places, spot))
        for (const x of holding(walls(slots, places, spot), item, w, bounds)) offers.push({ spot, x, extra })
    }
  return offers
}

function grown(places: ReadonlyMap<string, Place>, { slot, shelf, h }: Place): number {
  const already = [...places.values()].filter((place) => place.slot === slot && place.shelf === shelf)
  return Math.max(0, h - Math.max(0, ...already.map((place) => place.h)))
}

function choices(slots: Slots, state: State, { key, label, lane, anchor, on }: Ask, bounds: Room): readonly Choice[] {
  const { w, h } = label
  const offers =
    "item" in on ? itemOffers(slots, state, on.item, w, bounds) : pathOffers(slots, state, on.path, w, bounds)
  const marks = slots.items
    .filter((each) => each.lane === lane && each.kind === "moment" && !("item" in on && on.item === each))
    .map(middle)
  return offers.map(({ spot, x, extra }) => {
    const place = { ...spot, x, w, h }
    const over = marks.filter((mark) => x < mark && mark < x + w).length
    const off = x <= anchor && anchor <= x + w ? Math.abs(x + w / 2 - anchor) : 0
    const more = grown(state.places, place) + spot.shelf * price.shelf + over * price.over + off * price.offCentre
    return { state, key, place, cost: state.cost + more + extra }
  })
}

const spotOf = (place: Place | undefined) =>
  place === undefined ? "" : `${String(place.slot)} ${String(place.shelf)} ${String(place.x)}`

function best(choices: readonly Choice[]): readonly State[] {
  const found = new Map<string, Choice>()
  const lasts = new Map<State, string>()
  for (const { state } of choices) if (!lasts.has(state)) lasts.set(state, spotOf([...state.places.values()].at(-1)))
  for (const choice of choices.toSorted((a, b) => a.cost - b.cost)) {
    const ends = `${lasts.get(choice.state)!} ${spotOf(choice.place)}`
    if (!found.has(ends)) found.set(ends, choice)
    if (found.size === kept) break
  }
  return Array.from(found.values(), ({ state, key, place, cost }) => ({
    places: new Map(state.places).set(key, place),
    cost,
  }))
}

export function placeLabels(slots: Slots, bounds: Room): readonly State[] {
  let states: readonly State[] = [{ places: new Map(), cost: 0 }]
  for (const ask of asksOf(slots)) {
    states = best(states.flatMap((state) => choices(slots, state, ask, bounds)))
    if (states.length === 0)
      stop(
        "label",
        `The label of ${ask.whose} has no free place near its moment. Shorten it or its neighbours, leave one out, or enlarge that stretch with zoom.`,
      )
  }
  return states
}
