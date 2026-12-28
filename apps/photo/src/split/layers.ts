import { apart, type Box, type Edge, type Fill, type Plate, type Rgb, type Shade } from "./kinds.ts"
import type { Laid } from "./looks.ts"
import { around, type Piece } from "./pieces.ts"
import type { Seen } from "./split.ts"

type Placed = { readonly id: number; readonly parent: number; readonly name: string; readonly box: Box }
export type ShapeLayer = Placed & {
  readonly kind: "shape"
  readonly role: "button" | "field" | "bar" | "row" | "card" | "tag" | "box"
  readonly radius: Plate["radius"]
  readonly fill: Fill
  readonly edge: Edge | null
  readonly shade: Shade | null
}
export type WordsLayer = Placed & {
  readonly kind: "words"
  readonly text: string
  readonly family: string
  readonly weight: number
  readonly size: number
  readonly tracking: number
  readonly pitch: number
  readonly baseline: number
  readonly ascent: number
  readonly descent: number
  readonly color: Rgb
  readonly near?: boolean
}
export type PictureLayer = Placed & {
  readonly kind: "picture"
  readonly role: Piece["kind"]
  readonly colour: Rgb | null
  readonly text?: string
  readonly unsure?: boolean
  readonly rgba: Uint8Array
  readonly piece: Piece
}
export type Layer = ShapeLayer | WordsLayer | PictureLayer

type Drawn =
  | { readonly kind: "shape"; readonly box: Box; readonly plate: Plate; readonly home: number }
  | { readonly kind: "words"; readonly box: Box; readonly lines: readonly Lettered[]; readonly home: number }
  | { readonly kind: "picture"; readonly box: Box; readonly piece: Piece; readonly home: number }
type Lettered = Laid & { readonly look: NonNullable<Laid["look"]> }

const longName = 32
const tightest = 1
const loosest = 1.9
const farthest = 160
const large = 26
const [offLarge, offSmall] = [0.22, 0.38]

const holds = (a: Box, b: Box) => {
  const [x, y] = [b.x + b.w / 2, b.y + b.h / 2]
  const wide = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)
  const high = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)
  return x > a.x && y > a.y && x < a.x + a.w && y < a.y + a.h && wide * high > 0.9 * b.w * b.h
}

const seenOf = (page: Box, box: Box): Box => {
  const [x, y] = [Math.max(page.x, box.x), Math.max(page.y, box.y)]
  return {
    x,
    y,
    w: Math.min(page.x + page.w, box.x + box.w) - x,
    h: Math.min(page.y + page.h, box.y + box.h) - y,
  }
}

const homeOf = (plates: readonly Plate[], box: Box, upTo = plates.length) => {
  const [page, own] = [plates[0]!.box, seenOf(plates[0]!.box, box)]
  for (let at = upTo - 1; at > 0; at -= 1) if (holds(seenOf(page, plates[at]!.box), own)) return at
  return 0
}

function follows(last: Lettered, next: Lettered, pitch: number | undefined): boolean {
  const [a, b] = [last.look, next.look]
  const own = b.y - a.y
  return (
    a.cut.family === b.cut.family &&
    a.cut.weight === b.cut.weight &&
    Math.abs(a.size / b.size - 1) < 0.03 &&
    apart(a.colour, 0, b.colour, 0) < 24 &&
    Math.abs(last.box.x - next.box.x) < 0.25 * a.size &&
    own > tightest * a.size &&
    own < loosest * a.size &&
    (pitch === undefined || Math.abs(pitch - own) < 0.08 * a.size)
  )
}

function paragraphs(texts: readonly Lettered[], homes: ReadonlyMap<Lettered, number>): Lettered[][] {
  const open = texts.toSorted((a, b) => a.look.y - b.look.y || a.box.x - b.box.x)
  const groups: Lettered[][] = []
  const sideBySide = (own: Lettered) =>
    texts.some(
      (other) =>
        other !== own &&
        Math.abs(other.look.y - own.look.y) < 0.3 * own.look.size &&
        homes.get(other) === homes.get(own) &&
        Math.abs(
          other.box.x < own.box.x ? own.box.x - other.box.x - other.box.w : other.box.x - own.box.x - own.box.w,
        ) <
          1.2 * own.look.size,
    )
  for (const own of open) {
    const group = groups.find((each) => {
      const last = each.at(-1)!
      const pitch = each.length > 1 ? last.look.y - each.at(-2)!.look.y : undefined
      return homes.get(last) === homes.get(own) && follows(last, own, pitch) && !sideBySide(last) && !sideBySide(own)
    })
    if (group === undefined) groups.push([own])
    else group.push(own)
  }
  return groups
}

const short = (text: string) => {
  const plain = text.replace(/\s+/g, " ").trim()
  return plain.length <= longName ? plain : `${plain.slice(0, longName - 1).trimEnd()}…`
}

function shapeName(
  plate: Plate,
  inside: readonly Drawn[],
  page: Box,
  near: string,
): { role: ShapeLayer["role"]; name: string } {
  const { box, fill, edge } = plate
  const words = inside.flatMap((each) => (each.kind === "words" ? each.lines : []))
  const shapes = inside.filter(({ kind }) => kind === "shape").length
  const first = words.toSorted((a, b) => b.look.size - a.look.size || a.box.y - b.box.y || a.box.x - b.box.x)[0]
  const said = first === undefined ? "" : ` ${short(first.text)}`
  const letters = first?.look.size ?? 0
  const alone = inside.length === 1 ? inside[0] : undefined
  const letter = alone?.kind === "picture" ? alone.piece.text : first?.text
  if (isRound(plate) && inside.length === 1 && letter !== undefined && [...letter].length <= 2)
    return { role: "box", name: `Avatar ${letter}` }
  if (box.w > 0.9 * page.w && box.h < 0.25 * page.h)
    return {
      role: "bar",
      name: box.y < page.h / 3 ? "Top bar" : box.y > (page.h * 2) / 3 ? "Bottom bar" : `Band${said}`,
    }
  if (box.h > 0.7 * page.h && box.w < 0.4 * page.w) return { role: "bar", name: "Side bar" }
  const oneLine = first !== undefined && words.length <= 2 && box.h < 4.5 * letters && box.w < 26 * letters
  if (oneLine && shapes === 0) {
    const [left, right] = [first.box.x - box.x, box.x + box.w - first.box.x - first.box.w]
    const white = fill.kind === "flat" && Math.min(...fill.rgb) > 244 && edge !== null
    if (/^(search|find|type|enter|ask|your |go to|email)/i.test(first.text) && (right > 2 * left || white))
      return { role: "field", name: `Field${said}` }
    if (box.h < 2 * letters) return { role: "tag", name: `Tag${said}` }
    return { role: "button", name: `Button${said}` }
  }
  if (first !== undefined && /^(search|find |ask )/i.test(first.text) && words.length <= 3 && box.h < 5 * letters)
    return { role: "field", name: `Field${said}` }
  if (box.w > 6 * box.h && words.length > 0) return { role: "row", name: `Row${said}` }
  if (words.length > 0 || shapes > 0) return { role: "card", name: `Card${said}` }
  const kind = isRound(plate) ? "Circle" : box.w > 3 * box.h || box.h > 3 * box.w ? "Bar" : "Box"
  return { role: "box", name: `${kind}${near}` }
}

const isRound = ({ box, radius }: Plate) =>
  Math.min(...radius) > 0.45 * Math.min(box.w, box.h) && Math.abs(box.w - box.h) < 0.1 * box.w

const readable = ({ text, unsure }: Piece) => (text !== undefined && unsure !== true ? text : undefined)

type Spoken = { readonly text: string; readonly box: Box; readonly home: number }

const spokenIn = (drawn: readonly Drawn[]): Spoken[] =>
  drawn.flatMap((each): Spoken[] => {
    if (each.kind === "words") return each.lines.map(({ text, box }) => ({ text, box, home: each.home }))
    const text = each.kind === "picture" ? readable(each.piece) : undefined
    return text === undefined || [...text].length < 2 ? [] : [{ text, box: each.box, home: each.home }]
  })

function wordsBy({ box, home }: Drawn, spoken: readonly Spoken[]): string {
  const middle = box.y + box.h / 2
  const [first] = spoken
    .map((each) => {
      const { box: own } = each
      const across = Math.max(own.x - box.x - box.w, box.x - own.x - own.w, 0)
      const down = Math.max(own.y - box.y - box.h, box.y - own.y - own.h, 0)
      const level = middle > own.y - 4 && middle < own.y + own.h + 4
      const after = own.x > box.x ? 1 : 1.3
      return { each, far: (across * after + down * 2 + (level ? 0 : own.h)) * (each.home === home ? 1 : 2) }
    })
    .toSorted((a, b) => a.far - b.far)
  return first === undefined || first.far > farthest ? "" : ` ${short(first.each.text)}`
}

function pictureName(own: Extract<Drawn, { kind: "picture" }>, spoken: readonly Spoken[], home: Plate): string {
  const { kind, text, box } = own.piece
  const known = readable(own.piece)
  const letter = text !== undefined && [...text].length === 1
  if (letter && isRound(home)) return `Letter ${text}`
  if (text !== undefined && !letter) return known === undefined ? "Words" : short(known)
  const near = wordsBy(own, spoken)
  if (kind === "line") return "Line"
  if (kind === "photo") return `Photo${near}`
  return `${Math.max(box.w, box.h) > 120 ? "Picture" : "Icon"}${near}`
}

export function layersOf({ texts, plates, pieces, bare }: Seen): Layer[] {
  const page = { x: 0, y: 0, w: bare.width, h: bare.height }
  const set = texts.filter((text): text is Lettered => text.look !== null)
  const homes = new Map(set.map((text) => [text, homeOf(plates, text.box)]))
  const drawn: Drawn[] = [
    ...plates.map((plate, at): Drawn => ({
      kind: "shape",
      box: plate.box,
      plate,
      home: homeOf(plates, plate.box, at),
    })),
    ...pieces.map((piece): Drawn => ({ kind: "picture", box: piece.box, piece, home: homeOf(plates, piece.box) })),
    ...paragraphs(set, homes).map((lines): Drawn => ({
      kind: "words",
      box: lines.map(({ box }) => box).reduce(around),
      lines,
      home: homes.get(lines[0]!)!,
    })),
  ]
  const spoken = spokenIn(drawn)
  const used = new Map<string, number>()
  const only = (name: string) => {
    const count = (used.get(name) ?? 0) + 1
    used.set(name, count)
    return count === 1 ? name : `${name} ${count}`
  }
  const names = new Map<Drawn, { readonly name: string; readonly role: ShapeLayer["role"] }>()
  for (const own of drawn.toSorted((a, b) => Math.round((a.box.y - b.box.y) / 8) || a.box.x - b.box.x)) {
    const at = own.kind === "shape" ? plates.indexOf(own.plate) : -1
    const within = (each: Drawn): boolean => each.home === at || (each.home > at && holds(plates[at]!.box, each.box))
    const inside = at > 0 ? drawn.filter((each) => each !== own && within(each)) : []
    const { name, role } =
      own.kind === "words"
        ? { name: short(own.lines.map(({ text }) => text).join(" ")), role: "box" as const }
        : own.kind === "picture"
          ? { name: pictureName(own, spoken, plates[own.home]!), role: "box" as const }
          : at === 0
            ? { name: "Page", role: "box" as const }
            : shapeName(own.plate, inside, page, wordsBy(own, spoken))
    names.set(own, { name: only(name), role })
  }
  const coversHalf = (over: Box, { x, y, w, h }: Box) => {
    const wide = Math.min(over.x + over.w, x + w) - Math.max(over.x, x)
    const high = Math.min(over.y + over.h, y + h) - Math.max(over.y, y)
    return Math.min(wide, high) > 0 && wide * high > 0.5 * w * h
  }
  const lies = (photo: Drawn, on: Drawn) =>
    photo.kind === "picture" &&
    photo.piece.kind === "photo" &&
    on.kind === "shape" &&
    on.plate !== plates[0] &&
    photo.home === on.home &&
    coversHalf(photo.box, on.box)
  const orderOf = (own: Drawn, at: number) => {
    const above = drawn.findIndex((each) => lies(own, each))
    return above < 0 ? at : above - 0.5
  }
  const layers = drawn.map((own, id): Layer => {
    const { name, role } = names.get(own)!
    const base = { id, parent: id === 0 ? -1 : own.home, name, box: own.box }
    if (own.kind === "shape") {
      const { radius, fill, edge, shade } = own.plate
      const isOnPhoto = drawn.some((each) => lies(each, own))
      return { ...base, kind: "shape", role, radius, fill, edge, shade: isOnPhoto ? null : shade }
    }
    if (own.kind === "picture") {
      const { kind, colour, text, unsure, rgba } = own.piece
      return {
        ...base,
        kind: "picture",
        role: kind,
        colour,
        rgba,
        piece: own.piece,
        ...(text === undefined ? {} : { text }),
        ...(unsure === true ? { unsure } : {}),
      }
    }
    const { lines } = own
    const [first, last] = [lines[0]!.look, lines.at(-1)!.look]
    const near = lines.every(({ look }) => look.wrong > (look.size >= large ? offLarge : offSmall))
    return {
      ...base,
      kind: "words",
      text: lines.map(({ text }) => text).join("\n"),
      family: first.cut.family,
      weight: first.cut.weight,
      size: first.size,
      tracking: lines.reduce((sum, { look }) => sum + look.tracking, 0) / lines.length,
      pitch: lines.length === 1 ? first.size * 1.2 : (last.y - first.y) / (lines.length - 1),
      baseline: first.y,
      ascent: first.cut.ascent,
      descent: first.cut.descent,
      color: first.colour,
      ...(near ? { near } : {}),
      box: { ...own.box, x: Math.min(...lines.map(({ look }) => look.x)) },
    }
  })
  return layers.toSorted((a, b) => orderOf(drawn[a.id]!, a.id) - orderOf(drawn[b.id]!, b.id))
}
