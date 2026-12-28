import type { Hex, Resolved, ResolvedFace } from "@airdesign/doom"
import type { Mover, Now } from "../motion.js"
import { resting } from "../motion.js"
import type { Area, TypePiece, Typeface } from "../type-pieces.js"
import { caretAfter, caretShows, linesUnder, marksBehind } from "./bars.js"
import { counted } from "./count.js"
import { type Letter, type Row, type Written, writtenIn } from "./letters.js"
import { respaced } from "./respaced.js"
import { saidAs } from "./said.js"
import { type Held, isResting, together } from "./together.js"
import { type Rolled, turned } from "./turned.js"
import { typedUpTo } from "./typed.js"
import { areaOf, type Unit, unitsOf } from "./units.js"
import { hexOf } from "../hex.js"

const strip = { over: 1.12, under: 0.3, aside: 0.5 }
const markerInk: Hex = hexOf([255, 228, 92])
const none: Area = { x: 0, y: 0, w: 0, h: 0 }

type Shown = Rolled & {
  readonly face: ResolvedFace
  readonly color: Hex
  readonly poses: readonly Held[]
  readonly masked: boolean
}

const stripOf = ({ x, wide, baseline, size }: Row): Area => ({
  x: x - strip.aside * size,
  y: baseline - strip.over * size,
  w: wide + 2 * strip.aside * size,
  h: (strip.over + strip.under) * size,
})

const weighed = (face: ResolvedFace, weight: number | undefined): ResolvedFace => {
  if (weight === undefined || !face.variations.includes('"wght"')) return face
  const whole = Math.round(weight)
  return { ...face, weight: whole, variations: face.variations.replace(/"wght"\s+[\d.]+/u, `"wght" ${String(whole)}`) }
}

function wordsAt(
  design: Written,
  { count, text }: Now,
  typeface: Typeface,
  high: number,
): { rolled: readonly Rolled[]; rows: Written["rows"] } {
  if (text !== undefined) {
    const [from, to] = [saidAs(design, text.from, typeface, high), saidAs(design, text.to, typeface, high)]
    return turned(from, to, text.from === text.to ? 1 : text.time)
  }
  const { letters, rows } = count === undefined ? design : counted(design, count, typeface)
  return { rolled: letters.map((letter) => ({ letter, up: 0, seen: 1 })), rows }
}

const lastOf = <Name extends "ink" | "weight">(poses: readonly Now[], name: Name): Now[Name] | undefined =>
  poses.findLast((now) => now[name] !== undefined)?.[name]

function same(one: Shown, other: Shown): boolean {
  return (
    one.letter.line === other.letter.line &&
    one.letter.run === other.letter.run &&
    one.face.variations === other.face.variations &&
    one.color === other.color &&
    one.up === other.up &&
    one.seen === other.seen &&
    one.masked === other.masked &&
    one.poses.length === other.poses.length &&
    one.poses.every((pose, at) => pose === other.poses[at])
  )
}

function pieceOf(group: readonly Shown[], rows: readonly Row[]): TypePiece {
  const { letter, face, color, poses, masked, up, seen } = group[0]!
  const letters = group.map((shown) => shown.letter)
  const row = rows[letter.line]!
  const box = areaOf(letters, rows)
  const bars = linesUnder(letters, row.baseline + up)
  const posed = poses.length > 0 || seen !== 1
  const now = posed ? together(poses, box) : resting
  return {
    face,
    size: letter.run.size,
    color,
    box,
    glyphs: letters.flatMap(({ glyphs }) =>
      up === 0 ? glyphs : glyphs.map((glyph) => ({ ...glyph, y: glyph.y + up })),
    ),
    ...(bars.length > 0 && { bars }),
    ...(posed && { now: { ...now, opacity: now.opacity * seen } }),
    ...((masked || up !== 0) && { clip: stripOf(row) }),
  }
}

type Gap = { readonly before?: number; readonly after?: number }

function gapsIn(units: readonly Unit[], letters: readonly Letter[], rows: readonly Row[]): ReadonlyMap<number, Gap> {
  const gaps = new Map<number, Gap>()
  for (const { track, now, letters: on } of units) {
    const grows = now.scale * now.scaleX - 1
    if (track.part === undefined || track.by !== undefined || grows === 0) continue
    const across = on.toSorted((one, other) => letters[one]!.x - letters[other]!.x)
    const [first, last] = [across[0]!, across.at(-1)!]
    if (letters[first]!.line !== letters[last]!.line) continue
    const { w } = areaOf(
      on.map((at) => letters[at]!),
      rows,
    )
    gaps.set(first, { ...gaps.get(first), before: w * grows * now.pivot[0] })
    gaps.set(last, { ...gaps.get(last), after: w * grows * (1 - now.pivot[0]) })
  }
  return gaps
}

type Typing = { readonly share: number; readonly rested?: number | undefined; readonly letters: readonly number[] }

export function typePieces(
  { id, text, box }: Resolved,
  mover: Mover,
  typeface: Typeface,
  beat: number,
): readonly TypePiece[] {
  if (text === null) return []
  const whole = mover.now(id, beat)
  const { rolled, rows } = wordsAt(writtenIn(text), whole, typeface, box.h)
  const first = rolled.map(({ letter }) => letter)
  const units = mover.type(id).flatMap((track) => unitsOf(track, first, beat))
  const own: Unit[][] = first.map(() => [])
  for (const unit of units) for (const at of unit.letters) own[at]!.push(unit)

  const faces = first.map(({ run }, at) => {
    const weight = lastOf([whole, ...own[at]!.map(({ now }) => now)], "weight")
    return run.face === undefined ? undefined : weighed(run.face, weight)
  })
  const gaps = gapsIn(units, first, rows)
  const letters = respaced(first, rows, (letter, at) => {
    const { before = 0, after = 0 } = gaps.get(at) ?? {}
    const face = faces[at]
    const { face: usual, size, tracking, figures } = letter.run
    if (face === undefined || usual === undefined || face === usual) return { before, wide: letter.wide, after }
    const wide = (cut: ResolvedFace) => typeface.shaped(cut, size, letter.text, tracking, figures).wide
    return { before, wide: letter.wide + wide(face) - wide(usual), after }
  })

  const areas = new Map<Unit, Held>()
  const heldOf = (unit: Unit): Held => {
    const held = areas.get(unit)
    if (held !== undefined) return held
    const under = unit.letters.map((at) => letters[at]!)
    const area = areaOf(under, rows)
    const { track } = unit
    const inLine = track.part !== undefined && track.by === undefined
    const y = inLine ? rows[under.at(-1)!.line]!.baseline - area.h * unit.now.pivot[1] : area.y
    const made = { now: unit.now, area: { ...area, y } }
    areas.set(unit, made)
    return made
  }
  const everyLetter = [...letters.keys()]
  const typings: Typing[] = [{ share: whole.typed, rested: whole.caret, letters: everyLetter }]
  const pieces: TypePiece[] = []
  const pen = (area: readonly Area[], color: Hex, { run }: Letter) => {
    if (area.length > 0 && run.face !== undefined)
      pieces.push({ face: run.face, size: run.size, color, glyphs: [], bars: area, box: area[0] ?? none })
  }
  const mark = ({ mark: share, markFill }: Now, on: readonly number[]) => {
    if (share === undefined || share <= 0 || on.length === 0) return
    const under = on.map((at) => letters[at]!)
    pen(marksBehind(under, rows, share), markFill ?? markerInk, under[0]!)
  }
  mark(whole, everyLetter)
  for (const { now, letters: on } of units) {
    mark(now, on)
    typings.push({ share: now.typed, rested: now.caret, letters: on })
  }

  const hidden = new Set<number>()
  const carets: TypePiece[] = []
  for (const { share, rested, letters: on } of typings) {
    if ((share >= 1 && rested === undefined) || on.length === 0) continue
    const upTo = typedUpTo(
      on.map((at) => letters[at]!),
      share,
    )
    for (const at of on.slice(upTo)) hidden.add(at)
    if (rested === undefined || !caretShows(rested)) continue
    const at = on[Math.max(0, upTo - 1)]!
    const { run } = letters[at]!
    const box = caretAfter(letters[at]!, rows, upTo === 0)
    const poses = own[at]!.filter(({ now }) => !isResting(now)).map(heldOf)
    if (run.face === undefined) continue
    carets.push({
      face: run.face,
      size: run.size,
      color: lastOf([whole, ...own[at]!.map(({ now }) => now)], "ink") ?? run.color,
      glyphs: [],
      bars: [box],
      box,
      ...(poses.length > 0 && { now: together(poses, box) }),
    })
  }

  let group: Shown[] = []
  const flush = () => {
    if (group.some(({ letter }) => letter.text.trim() !== "")) pieces.push(pieceOf(group, rows))
    group = []
  }
  for (const [at, letter] of letters.entries()) {
    const face = faces[at]
    if (face === undefined || hidden.has(at)) continue
    const mine = own[at]!
    const moving = mine.filter(({ now }) => !isResting(now))
    const shown: Shown = {
      letter,
      up: rolled[at]!.up,
      seen: rolled[at]!.seen,
      face,
      color: lastOf([whole, ...mine.map(({ now }) => now)], "ink") ?? letter.run.color,
      poses: moving.map(heldOf),
      masked: moving.some(({ now }) => (now.mask ?? 0) > 0),
    }
    if (group.length > 0 && !same(group.at(-1)!, shown)) flush()
    group.push(shown)
  }
  flush()
  return [...pieces, ...carets]
}
