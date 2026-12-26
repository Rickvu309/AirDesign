import type { Shot } from "../film.js"
import { blankPaper, pixelsIn, type Sides } from "../photo/picture.js"
import { type Box, type Found, type Piece, piecesIn, ringed } from "./pieces.js"
import { around, cardsBy, holds, middleOf } from "./plan.js"
import { type Sheet, sheetOf } from "./skin.js"
import { type Verb, verbs } from "./verbs.js"

export type Read = Found & {
  readonly sheet: Sheet
  readonly width: number
  readonly height: number
  readonly data: Uint8ClampedArray
  readonly frame: Box
}

const widestSheet = 4096

export function frameIn(image: Sides, { width, height }: Sides): Box {
  const down = Math.round((image.height * width) / image.width)
  if (Math.abs(down - height) <= 1) return { x: 0, y: 0, width, height }
  if (down < height) return { x: 0, y: 0, width, height: down }
  const across = Math.round((image.width * height) / image.height)
  return { x: Math.round((width - across) / 2), y: 0, width: across, height }
}

function laidIn(image: ImageBitmap, frame: Box, { width, height }: Sides): OffscreenCanvas {
  const large = Math.min(image.width / frame.width, widestSheet / Math.max(width, height))
  const canvas = new OffscreenCanvas(Math.round(width * large), Math.round(height * large))
  const pen = canvas.getContext("2d", { willReadFrequently: true })!
  const [left, across, down] = [frame.x, frame.width, frame.height].map((side) => Math.round(side * large)) as [
    number,
    number,
    number,
  ]
  const lay = () => {
    pen.fillStyle = blankPaper
    pen.fillRect(left, 0, across, down)
    pen.drawImage(image, left, 0, across, down)
  }
  lay()
  const [red, green, blue] = pen.getImageData(left + 1, down - 2, 1, 1).data
  pen.fillStyle = `rgb(${red} ${green} ${blue})`
  pen.fillRect(0, 0, canvas.width, canvas.height)
  lay()
  return canvas
}

export function readIn(image: ImageBitmap, sides: Sides, shot: Shot): Read {
  const { width, height } = sides
  const frame = frameIn(image, sides)
  const canvas = laidIn(image, frame, sides)
  const { data } = pixelsIn(canvas, width, height)
  const found = piecesIn({ data, width, height }, askedFor(shot, "press", frame))
  const text = found.pieces.filter(({ height: down }) => down < height / 8)
  if (verbIn(shot) !== "stand") ringed(found.faces, text, width, Math.ceil(width / 900))
  return { ...found, sheet: sheetOf(canvas, found.faces, width, height), width, height, data, frame }
}

function askedFor({ set }: Shot, name: string, frame: Box): Box | null {
  const value = set?.props[name]
  if (typeof value !== "string") return null
  const shares = value
    .trim()
    .split(/[\s,]+/)
    .map(Number)
  if (shares.length !== 4 || !shares.every((share) => share >= 0 && share <= 1)) return null
  const [x, y, across, down] = shares as [number, number, number, number]
  if (across === 0 || down === 0) return null
  return {
    x: frame.x + x * frame.width,
    y: frame.y + y * frame.height,
    width: across * frame.width,
    height: down * frame.height,
  }
}

function biggest({ pieces, width, height }: Read, unit: number): Box {
  const cards = pieces.filter((piece) => {
    const share = (piece.width * piece.height) / width / height
    return (piece.own !== null || piece.whole) && share > 0.1 && share < 0.6
  })
  const [best] = cards.toSorted((a, b) => b.width * b.height - a.width * a.height)
  if (best !== undefined) return around([best, ...cardsBy(pieces, best, unit).map((index) => pieces[index]!)])
  return pieces.length === 0 ? { x: 0, y: 0, width, height } : around(pieces)
}

function wordsBy(pieces: readonly Piece[], press: Box): Box {
  const letters = pieces.filter(({ own, width, height }) => own === null && Math.max(width, height) < 80)
  const [middle, down] = middleOf(press)
  const homes = [...pieces.entries()]
    .filter(([, { own, x, y, width, height }]) => {
      const inside = middle > x && middle < x + width && down > y && down < y + height
      return own !== null && inside && width * height > 1.6 * press.width * press.height
    })
    .toSorted(([, a], [, b]) => a.width * a.height - b.width * b.height)
  const near = homes
    .map(([home]) => letters.filter((each) => each.under === home && !holds(press, each)))
    .find((each) => each.length > 3)
  const found = near ?? letters.filter((each) => holds(press, each))
  return found.length === 0 ? press : around(found)
}

function buttonIn({ pieces, width, height }: Read, unit: number): Box | null {
  const named = (home: number) => pieces.filter(({ under, own }) => under === home && own === null).length
  const buttons = [...pieces.entries()].filter(([index, { own, width: across, height: down }]) => {
    const sized = down > 22 * unit && down < 110 * unit && across < Math.min(0.96 * width, 9 * down)
    return own !== null && sized && named(index) > 0 && named(index) < 24
  })
  const strength = ({ on, own, y }: Piece) => {
    const apart = [16, 8, 0].reduce(
      (most, by) => Math.max(most, Math.abs(((own! >> by) & 255) - ((on >> by) & 255))),
      0,
    )
    return apart / 255 + y / height
  }
  return buttons.map(([, piece]) => piece).toSorted((a, b) => strength(b) - strength(a))[0] ?? null
}

function lastWords({ pieces, width, height }: Read, unit: number): Box {
  const letters = pieces.filter((piece) => piece.own === null && piece.height < 80 * unit)
  const lowest = letters.toSorted((a, b) => b.y - a.y)[0]
  if (lowest === undefined) return { x: width * 0.45, y: height * 0.45, width: width * 0.1, height: height * 0.1 }
  const line = letters.filter(({ y, height: down }) => Math.abs(y + down - lowest.y - lowest.height) < 14 * unit)
  return around(line)
}

export const verbIn = ({ set }: Shot): Verb => verbs.find((verb) => verb === set?.props.verb) ?? "stand"

export type Places = { readonly press: Box; readonly hero: Box; readonly words: Box }

export function placesIn(shot: Shot, before: Read, after: Read, unit: number): Places {
  const press = askedFor(shot, "press", before.frame) ?? buttonIn(before, unit) ?? lastWords(before, unit)
  return {
    press,
    hero: askedFor(shot, "hero", after.frame) ?? biggest(after, unit),
    words: askedFor(shot, "words", before.frame) ?? wordsBy(before.pieces, press),
  }
}
