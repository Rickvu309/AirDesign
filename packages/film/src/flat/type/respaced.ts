import type { Letter, Row } from "./letters.js"

export const moved = (letter: Letter, by: number): Letter =>
  by === 0
    ? letter
    : { ...letter, x: letter.x + by, glyphs: letter.glyphs.map((glyph) => ({ ...glyph, x: glyph.x + by })) }

export const leftOver = ({ align }: Row, room: number) => (align === "center" ? room / 2 : align === "right" ? room : 0)

export type Room = { readonly before: number; readonly wide: number; readonly after: number }

export function respaced(
  letters: readonly Letter[],
  rows: readonly Row[],
  roomFor: (letter: Letter, at: number) => Room,
): readonly Letter[] {
  const rooms = letters.map(roomFor)
  const kept = ({ before, wide, after }: Room, at: number) =>
    Math.abs(before) + Math.abs(after) + Math.abs(wide - letters[at]!.wide) < 1e-6
  if (rooms.every(kept)) return letters
  const shifts = new Array<number>(letters.length).fill(0)
  for (const [line, row] of rows.entries()) {
    const own = letters.flatMap((letter, at) => (letter.line === line ? [at] : []))
    const across = own.toSorted((one, other) => letters[one]!.x - letters[other]!.x)
    let more = 0
    for (const at of across) {
      const { before, wide, after } = rooms[at]!
      shifts[at] = more + before
      more += before + wide - letters[at]!.wide + after
    }
    const from = leftOver(row, -more)
    for (const at of own) shifts[at]! += from
  }
  return letters.map((letter, at) => ({ ...moved(letter, shifts[at]!), wide: rooms[at]!.wide }))
}
