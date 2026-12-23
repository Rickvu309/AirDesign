export type Size = { readonly w: number; readonly h: number }
export type Box = Size & { readonly x: number; readonly y: number }
export type Label = Size & { readonly id?: string }
export type Stretch = { readonly from: number; readonly to: number }
export type Span = Stretch & { readonly id: string; readonly lane: string; readonly label?: Label }
export type Moment = { readonly id: string; readonly lane: string; readonly at: number; readonly label?: Label }
export type Message = { readonly from: string; readonly to: string; readonly at: number; readonly label?: Label }

export type Asked = {
  readonly box: Box
  readonly lanes: readonly string[]
  readonly spans: readonly Span[]
  readonly moments: readonly Moment[]
  readonly messages: readonly Message[]
  readonly zoom: readonly Stretch[]
  readonly ticks?: readonly number[]
  readonly tick: Size
  readonly bar: number
}

export class TimelineFault extends Error {
  readonly field: string
  constructor(field: string, note: string) {
    super(note)
    this.field = field
  }
}

export const stop = (field: string, note: string): never => {
  throw new TimelineFault(field, note)
}

export const quoted = (names: readonly string[]) => names.map((name) => `"${name}"`).join(", ")

type Fields = Readonly<Record<string, unknown>>

const most = { items: 30, lanes: 12, zoom: 4, ticks: 40 }
const usualTick = { w: 80, h: 32 }
const usualBar = 48
const paintSlack = 1

const isFields = (raw: unknown): raw is Fields => typeof raw === "object" && raw !== null && !Array.isArray(raw)
const isNumber = (raw: unknown): raw is number => typeof raw === "number" && Number.isFinite(raw)

function fieldsOf(raw: unknown, field: string, known: readonly string[]): Fields {
  if (!isFields(raw)) return stop(field, `Give ${field} as { ${known.join(", ")} }.`)
  const extra = Object.keys(raw).find((key) => !known.includes(key))
  return extra === undefined ? raw : stop(`${field}.${extra}`, `${field} takes ${known.join(", ")}.`)
}

function listOf<T>(raw: unknown, field: string, cap: number, read: (item: unknown, field: string) => T): readonly T[] {
  if (raw === undefined) return []
  if (!Array.isArray(raw) || raw.length > cap) return stop(field, `Give ${field} as a list of at most ${String(cap)}.`)
  return raw.map((item, at) => read(item, `${field}[${String(at)}]`))
}

const numberOf = (raw: unknown, field: string): number => (isNumber(raw) ? raw : stop(field, `Give ${field} a number.`))
const sizeOf = (raw: unknown, field: string): number =>
  isNumber(raw) && raw > 0 ? raw : stop(field, `Give ${field} a number of pixels above 0.`)
const wordOf = (raw: unknown, field: string): string =>
  typeof raw === "string" && raw !== "" ? raw : stop(field, `Give ${field} a name.`)

function labelOf(raw: unknown, field: string): { readonly label?: Label } {
  if (raw === undefined) return {}
  const { id, w, h } = fieldsOf(raw, field, ["w", "h", "id"])
  return {
    label: {
      w: Math.ceil(sizeOf(w, `${field}.w`)) + paintSlack,
      h: Math.ceil(sizeOf(h, `${field}.h`)),
      ...(id === undefined ? {} : { id: wordOf(id, `${field}.id`) }),
    },
  }
}

function stretchOf(from: unknown, to: unknown, field: string): Stretch {
  const stretch = { from: numberOf(from, `${field}.from`), to: numberOf(to, `${field}.to`) }
  return stretch.to > stretch.from ? stretch : stop(`${field}.to`, `${field} ends at or before it starts.`)
}

const spanOf = (raw: unknown, field: string): Span => {
  const { id, lane, from, to, label } = fieldsOf(raw, field, ["id", "lane", "from", "to", "label"])
  return {
    id: wordOf(id, `${field}.id`),
    lane: wordOf(lane, `${field}.lane`),
    ...stretchOf(from, to, field),
    ...labelOf(label, `${field}.label`),
  }
}

const momentOf = (raw: unknown, field: string): Moment => {
  const { id, lane, at, label } = fieldsOf(raw, field, ["id", "lane", "at", "label"])
  return {
    id: wordOf(id, `${field}.id`),
    lane: wordOf(lane, `${field}.lane`),
    at: numberOf(at, `${field}.at`),
    ...labelOf(label, `${field}.label`),
  }
}

const messageOf = (raw: unknown, field: string): Message => {
  const { from, to, at, label } = fieldsOf(raw, field, ["from", "to", "at", "label"])
  return {
    from: wordOf(from, `${field}.from`),
    to: wordOf(to, `${field}.to`),
    at: numberOf(at, `${field}.at`),
    ...labelOf(label, `${field}.label`),
  }
}

const zoomOf = (raw: unknown, field: string): Stretch => {
  const { from, to } = fieldsOf(raw, field, ["from", "to"])
  return stretchOf(from, to, field)
}

function boxOf(raw: unknown): Box {
  const { x, y, w, h } = fieldsOf(raw, "box", ["x", "y", "w", "h"])
  return { x: numberOf(x, "box.x"), y: numberOf(y, "box.y"), w: sizeOf(w, "box.w"), h: sizeOf(h, "box.h") }
}

function tickOf(raw: unknown): Size {
  if (raw === undefined) return usualTick
  const { w, h } = fieldsOf(raw, "tick", ["w", "h"])
  return { w: sizeOf(w, "tick.w"), h: sizeOf(h, "tick.h") }
}

function held(asked: Asked): Asked {
  const items = [...asked.spans, ...asked.moments]
  if (items.length === 0) stop("spans", "Give at least one span or moment.")
  if (items.length + asked.messages.length > most.items)
    stop("spans", `One slide holds at most ${String(most.items)} spans, moments and messages in all. Show fewer.`)
  const twin = asked.lanes.find((lane, at) => asked.lanes.indexOf(lane) !== at)
  if (twin !== undefined) stop("lanes", `Two lanes are named "${twin}". Give each its own name.`)
  const ids = items.map(({ id }) => id)
  const same = ids.find((id, at) => ids.indexOf(id) !== at)
  if (same !== undefined) stop("spans", `Two items have the id "${same}". Give each its own.`)
  const lost = items.find(({ lane }) => !asked.lanes.includes(lane))
  if (lost !== undefined) stop("lanes", `"${lost.id}" is on lane "${lost.lane}", which lanes does not list.`)
  return asked
}

export function readTimeline(raw: Fields): Asked {
  return held({
    box: boxOf(raw["box"]),
    lanes: listOf(raw["lanes"], "lanes", most.lanes, wordOf),
    spans: listOf(raw["spans"], "spans", most.items, spanOf),
    moments: listOf(raw["moments"], "moments", most.items, momentOf),
    messages: listOf(raw["messages"], "messages", most.items, messageOf),
    zoom: listOf(raw["zoom"], "zoom", most.zoom, zoomOf).toSorted((a, b) => a.from - b.from),
    ...(raw["ticks"] === undefined ? {} : { ticks: listOf(raw["ticks"], "ticks", most.ticks, numberOf) }),
    tick: tickOf(raw["tick"]),
    bar: raw["bar"] === undefined ? usualBar : sizeOf(raw["bar"], "bar"),
  })
}
