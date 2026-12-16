export type Point = [number, number]
const symbols = [
  "rug",
  "plant",
  "bed",
  "sofa",
  "armchair",
  "chair",
  "stool",
  "dining",
  "table",
  "kitchen",
  "wc",
  "basin",
  "shower",
  "wardrobe",
  "desk",
  "appliance",
  "lamp",
  "car",
  "stair",
  "stairL",
] as const
const sameAs: Readonly<Record<string, (typeof symbols)[number]>> = {
  coffeeTable: "table",
  diningTable: "table",
  island: "kitchen",
  shelf: "wardrobe",
  altar: "wardrobe",
  fridge: "appliance",
  oven: "appliance",
  washer: "appliance",
  floorLamp: "lamp",
}

export class PlanError extends Error {
  readonly field: string
  constructor(field: string, fix: string) {
    super(field + ". " + fix)
    this.field = field
  }
}

function object(value: unknown, field: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new PlanError(field, "Give an object.")
  return value as Record<string, unknown>
}

function list(value: unknown, field: string, min = 0, max = 24): unknown[] {
  if (value === undefined && !min) return []
  if (!Array.isArray(value) || value.length < min || value.length > max)
    throw new PlanError(field, "Give an array with " + String(min) + " to " + String(max) + " entries.")
  return value
}

function number(value: unknown, field: string, min = -100, max = 100) {
  if (typeof value !== "number" || !(value >= min && value <= max))
    throw new PlanError(field, "Give a number from " + String(min) + " to " + String(max) + ".")
  return value
}

function choice<T extends string>(value: unknown, options: readonly T[], field: string) {
  const found = options.find((option) => option === value)
  if (found === undefined) throw new PlanError(field, "Use " + options.join(", ") + ".")
  return found
}

function flag(value: unknown, field: string, fallback: boolean) {
  if (value === undefined) return fallback
  if (typeof value !== "boolean") throw new PlanError(field, "Use true or false.")
  return value
}

function text(value: unknown, field: string) {
  if (typeof value !== "string" || !value.trim() || value.length > 80)
    throw new PlanError(field, "Give a name of 1 to 80 characters.")
  return value
}

function point(value: unknown, field: string, min = -100): Point {
  const [x, y] = list(value, field, 2, 2)
  return [number(x, field, min), number(y, field, min)]
}

export function area(outline: Point[]) {
  return outline.reduce((sum, [x, y], i) => sum + x * outline.at(i - 1)![1] - y * outline.at(i - 1)![0], 0) / 2
}

function room(value: unknown, index: number) {
  const key = "rooms[" + String(index) + "]"
  const r = object(value, key)
  const outline = list(r.outline, key + ".outline", 3).map((p) => point(p, key + ".outline"))
  if (area(outline) <= 0) throw new PlanError(key + ".outline", "List inside corners anticlockwise with y down.")
  const lengths = outline.map(([x, y], i) => {
    const [u, v] = outline[(i + 1) % outline.length]!
    const length = Math.hypot(u - x, v - y)
    if (length < 0.01) throw new PlanError(key + ".outline", "Remove repeated corners.")
    return length
  })
  function openings(type: "doors" | "windows") {
    return list(r[type], key + "." + type).map((item, i) => {
      const field = key + "." + type + "[" + String(i) + "]"
      const o = object(item, field)
      const wall = number(o.wall, field + ".wall", 0, outline.length - 1)
      if (!Number.isInteger(wall)) throw new PlanError(field + ".wall", "Count whole sides from zero.")
      const at = number(o.at, field + ".at", 0),
        width = number(o.width, field + ".width", 0.01)
      if (at + width > lengths[wall]! + 0.001)
        throw new PlanError(field + ".at", "Move the " + type.slice(0, -1) + " or reduce width to fit the wall.")
      return {
        field,
        wall,
        at,
        width,
        kind:
          type === "windows"
            ? "window"
            : choice(o.kind === undefined ? "door" : o.kind, ["door", "front", "garage"] as const, field + ".kind"),
        hinge: choice(o.hinge === undefined ? "start" : o.hinge, ["start", "end"], field + ".hinge"),
        into: flag(o.into, field + ".into", true),
        name: o.name === undefined ? undefined : text(o.name, field + ".name"),
      }
    })
  }
  const furniture = list(r.furniture, key + ".furniture").map((item, i) => {
    const field = key + ".furniture[" + String(i) + "]"
    const piece = object(item, field),
      kind = choice(
        typeof piece.kind === "string" && Object.hasOwn(sameAs, piece.kind) ? sameAs[piece.kind] : piece.kind,
        symbols,
        field + ".kind",
      )
    const size = point(piece.size, field + ".size", 0.01)
    if (kind === "stairL" && Math.min(...size) < 1.8)
      throw new PlanError(field + ".size", "Give the L stair at least 1.8 m each way for a 1 m landing.")
    if (kind === "stair" && size[1] < 1.8)
      throw new PlanError(field + ".size", "Give the straight stair at least 1.8 m depth.")
    return {
      kind,
      at: point(piece.at, field + ".at"),
      size,
      turn: piece.turn === undefined ? 0 : number(piece.turn, field + ".turn", -360, 360),
    }
  })
  return {
    name: text(r.name, key + ".name"),
    outline,
    lengths,
    wall: r.wall === undefined ? 0.2 : number(r.wall, key + ".wall", 0.04, 1),
    zone: r.zone === undefined ? undefined : choice(r.zone, ["public", "sleep", "wet"] as const, key + ".zone"),
    openings: [...openings("doors"), ...openings("windows")],
    furniture,
  }
}

export type Room = ReturnType<typeof room>
export type Piece = Room["furniture"][number]
export type Opening = Room["openings"][number]

const sides = ["left", "right", "top", "bottom"] as const
export type Side = (typeof sides)[number]
export function readPlan(input: {
  rooms?: unknown
  camera?: unknown
  north?: unknown
  lot?: unknown
  clearArea?: unknown
  street?: unknown
  party?: unknown
}) {
  const rooms = list(input.rooms, "rooms", 1, 8).map(room)
  if (new Set(rooms.map((r) => r.name)).size !== rooms.length)
    throw new PlanError("rooms.name", "Name each room differently.")
  let camera
  if (input.camera !== undefined) {
    const field = "camera [x,y,turn]"
    const [x, y, turn] = list(input.camera, field, 3, 3)
    camera = { at: point([x, y], field), turn: number(turn, field, -360, 360) }
  }
  const street = input.street === undefined ? undefined : choice(input.street, sides, "street")
  const party = list(input.party, "party", 0, 4).map((side) => choice(side, sides, "party"))
  if (street && party.includes(street)) throw new PlanError("party", "Remove the street side from party walls.")
  const lot = input.lot === undefined ? undefined : point(input.lot, "lot", 0.01)
  const clearArea = input.clearArea === undefined ? undefined : number(input.clearArea, "clearArea", 0.01, 10000)
  return { rooms, camera, street, party, lot, clearArea, north: flag(input.north, "north", false) }
}
