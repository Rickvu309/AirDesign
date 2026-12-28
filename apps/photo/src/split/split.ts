import type { Bitmap, Box, Plate } from "./kinds.ts"
import { isPartOfDrawing } from "./clean.ts"
import { draw } from "./drawn.ts"
import { type Mark, marksIn, owners } from "./marks.ts"
import { around, joined, lay, type Piece, pieceOf } from "./pieces.ts"
import { platesIn } from "./plates.ts"
import { groundAt } from "./step.ts"
import { type Text, textsIn } from "./texts.ts"
import { looksOf, type Laid, write } from "./looks.ts"
import type { Cut } from "./faces.ts"
import { type Trouble, troubleIn } from "./trouble.ts"
import type { TextRuns } from "./words.ts"

const rounds = 3
const solid = 0.3
const mostly = 0.5
const lineHigh = 1.5
const round = 0.08

export type Seen = {
  readonly texts: Laid[]
  readonly plates: Plate[]
  readonly pieces: Piece[]
  readonly picture: Bitmap
  readonly bare: Bitmap
  readonly ground: Bitmap
  readonly drawn: Bitmap
  readonly own: Uint16Array
  readonly trouble: Trouble | undefined
}

function without(picture: Bitmap, texts: readonly Text[]): Bitmap {
  const rgb = Uint8Array.from(picture.rgb)
  const { width, height } = picture
  const reach = 2
  for (const { ink, ground } of texts) {
    if (!ink.even) continue
    const { box, mask, behind } = ink
    for (let y = 0; y < box.h; y += 1)
      for (let x = 0; x < box.w; x += 1) {
        if (mask[y * box.w + x] === 0) continue
        for (let row = Math.max(0, box.y + y - reach); row <= Math.min(height - 1, box.y + y + reach); row += 1)
          for (
            let column = Math.max(0, box.x + x - reach);
            column <= Math.min(width - 1, box.x + x + reach);
            column += 1
          )
            for (let part = 0; part < 3; part += 1)
              rgb[(row * width + column) * 3 + part] =
                ground === undefined ? behind[part]! : Math.round(groundAt(ground, column, row, part))
      }
  }
  return { rgb, width, height }
}

const holds = (a: Box, b: Box, by: number) =>
  b.x >= a.x - by && b.y >= a.y - by && b.x + b.w <= a.x + a.w + by && b.y + b.h <= a.y + a.h + by

const hasWords = ({ box }: Plate, texts: readonly Text[]) =>
  texts.some((text) => text.ink.even && holds(box, text.box, 1))

const partOf = ({ box }: Plate, marks: readonly Mark[]) =>
  marks.some(
    (mark) =>
      mark.line === null &&
      holds(mark.box, box, 1) &&
      mark.cells.length > solid * (mark.box.w * mark.box.h - box.w * box.h),
  )

const wordsAsPicture = (picture: Bitmap, bare: Bitmap, { ink, text, unsure }: Laid): Piece => {
  const { box, mask, colour } = ink
  const own = new Uint16Array(picture.width * picture.height)
  const cells: number[] = []
  for (let at = 0; at < mask.length; at += 1)
    if (mask[at] === 1) cells.push((box.y + Math.floor(at / box.w)) * picture.width + box.x + (at % box.w))
  return {
    ...pieceOf(picture, bare, own, { box, owner: 0, cells, line: colour }),
    kind: "words",
    text,
    unsure: unsure === true,
  }
}

const isRing = (text: string, { w, h }: Box) => /^[Oo0]$/u.test(text) && Math.abs(w / h - 1) < round

const inBox = (line: Box, { x, y, w, h }: Box) => {
  const [middle, level] = [x + w / 2 - line.x, y + h / 2 - line.y]
  return middle >= 0 && level >= 0 && middle <= line.w && level <= line.h && h <= lineHigh * line.h
}

function byLine(marks: readonly Mark[], mixed: readonly Laid[]): Mark[] {
  const lines = new Map<string, Mark>()
  const rest: Mark[] = []
  for (const mark of marks) {
    const line = mark.line === null ? mixed.findIndex(({ box }) => inBox(box, mark.box)) : -1
    if (line < 0) {
      rest.push(mark)
      continue
    }
    const key = `${String(line)} ${String(mark.owner)}`
    const own = lines.get(key)
    lines.set(
      key,
      own === undefined ? mark : { ...own, box: around(own.box, mark.box), cells: [...own.cells, ...mark.cells] },
    )
  }
  return [...rest, ...lines.values()]
}

function withWords(piece: Piece, mixed: readonly Laid[]): Piece {
  const { box } = piece
  const held = mixed.filter(({ box: own }) => {
    const wide = Math.min(box.x + box.w, own.x + own.w) - Math.max(box.x, own.x)
    const high = Math.min(box.y + box.h, own.y + own.h) - Math.max(box.y, own.y)
    return Math.min(wide, high) > 0 && (wide * high > mostly * own.w * own.h || inBox(own, box))
  })
  return held.length === 0 ? piece : { ...piece, text: held.map(({ text }) => text).join(" "), unsure: true }
}

export async function see(
  picture: Bitmap,
  runs: TextRuns,
  cuts: readonly Cut[],
  said: readonly string[],
  full = picture,
): Promise<Seen> {
  const { level, texts: read, lines } = await textsIn(picture, runs, said)
  const laid = looksOf(level, read, cuts, said)
  const trouble = troubleIn(picture, { texts: laid, lines }, full)
  const found =
    trouble === undefined ? laid : laid.map((own) => (own.given === true ? own : { ...own, look: null, unsure: true }))
  const texts = found.filter(
    ({ look, text, unsure, box }) => look !== null || (unsure === true && !isRing(text, box)) || [...text].length > 2,
  )
  const bare = without(picture, texts)
  let { plates, drawn } = platesIn(bare)
  let own = owners(bare, plates)
  let marks = joined(marksIn(bare, drawn, plates, own))
  for (let round = 0; round < rounds; round += 1) {
    const isPart = (plate: Plate) => partOf(plate, marks) || isPartOfDrawing(bare, drawn, plate)
    const kept = plates.filter((plate, at) => at === 0 || hasWords(plate, texts) || !isPart(plate))
    if (kept.length === plates.length) break
    plates = kept
    drawn = { ...bare, rgb: new Uint8Array(bare.rgb.length) }
    for (const plate of plates) draw(drawn, plate)
    own = owners(bare, plates)
    marks = joined(marksIn(bare, drawn, plates, own))
  }
  const mixed = texts.filter(({ ink }) => !ink.even)
  const pieces = [
    ...byLine(marks, mixed).map((mark) => withWords(pieceOf(bare, drawn, own, mark), mixed)),
    ...texts.filter(({ look, ink }) => look === null && ink.even).map((text) => wordsAsPicture(picture, bare, text)),
  ]
  const ground = { ...drawn, rgb: Uint8Array.from(drawn.rgb) }
  for (const piece of pieces) lay(drawn, piece)
  for (const { text, look } of texts) if (look !== null) write(drawn, text, look)
  return { texts, plates, pieces, picture, bare, ground, drawn, own, trouble }
}
