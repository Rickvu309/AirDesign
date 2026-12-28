import type { SplitPart } from "./deck-host.js"

type Sized = { readonly width: number; readonly height: number }
type Part = Pick<SplitPart, "id" | "parent" | "box"> & { readonly kind: string; readonly text?: string | undefined }

const [narrow, tall] = [1.6, 2.5]
const barHigh = 0.065
const [bandFrom, bandTo] = [0.045, 0.12]
const [leftmost, rightmost] = [0.45, 0.75]
const [cardWide, cardHigh] = [0.85, 0.2]
const sameHigh = 0.25
const tight = 0.013
const slim = 0.4
const fewestSlivers = 3
const clock = /^\d{1,2}[:.]\d\d(?: ?[AaPp]\.?[Mm]\.?)?$/u
const lately = /^(?:now|just now|\d{1,2} ?m(?:in)?(?: ago)?)$/iu

const isPhone = ({ width, height }: Sized) => height > narrow * width && height < tall * width
const middleOf = ({ box }: Part) => box.y + box.h / 2

const isBeside = (part: Part, clock: Part) =>
  middleOf(part) > clock.box.y - clock.box.h / 2 && middleOf(part) < clock.box.y + 1.5 * clock.box.h

export function statusBar<Own extends Part>(parts: readonly Own[], size: Sized): readonly Own[] {
  if (!isPhone(size)) return []
  const top = parts.filter(({ box }) => box.y + box.h <= barHigh * size.height)
  const time = top.find(({ kind, text, box }) => {
    return kind === "words" && clock.test(text ?? "") && box.x + box.w / 2 < 0.6 * size.width
  })
  if (time === undefined) return []
  const own = top.filter((part) => isBeside(part, time))
  return own.some(({ box }) => box.x > 0.6 * size.width) ? own : []
}

export type Over = { readonly from: string; readonly isSure: boolean; readonly box: Part["box"] }

export function messageOver(parts: readonly Part[], size: Sized): Over | undefined {
  if (!isPhone(size)) return undefined
  const [from, to] = [bandFrom * size.height, bandTo * size.height]
  const inBand = parts.filter((part) => part.kind === "words" && middleOf(part) > from && middleOf(part) < to)
  const time = inBand.find(({ text, box }) => lately.test(text ?? "") && box.x > rightmost * size.width)
  if (time === undefined) return undefined
  const under = parts.filter(({ kind, box }) => {
    const isWide = kind !== "words" && kind !== "group" && box.w > cardWide * size.width
    const [middle, bottom] = [middleOf(time), box.y + box.h]
    return isWide && box.h < cardHigh * size.height && box.y < middle && bottom > middle
  })
  if (under.length === 0) return undefined
  const beside = inBand
    .filter(({ box }) => box.x < leftmost * size.width)
    .toSorted((a, b) => Math.abs(middleOf(a) - middleOf(time)) - Math.abs(middleOf(b) - middleOf(time)))[0]
  const near = 0.01 * size.width
  const below = parts.filter(({ box }) => box.y > Math.max(...under.map((own) => own.box.y + own.box.h)) - near)
  const isAnother = under.some(({ box }) =>
    below.some((part) => {
      const isSameWide = Math.abs(part.box.x - box.x) < near && Math.abs(part.box.w - box.w) < 2 * near
      const isNext = part.box.y < box.y + 1.5 * box.h
      return part.kind !== "words" && isNext && isSameWide && Math.abs(part.box.h - box.h) < sameHigh * box.h
    }),
  )
  const lines = below.filter(({ kind }) => kind === "words")
  const isRow =
    beside !== undefined &&
    lines.some(({ box }) => Math.abs(box.x - beside.box.x) < near) &&
    lines.some(({ box }) => Math.abs(box.x + box.w - time.box.x - time.box.w) < near)
  if (isAnother || isRow) return undefined
  const { box } = under.at(-1)!
  const [bottom, right] = [box.y + box.h, box.x + box.w]
  const isSure = parts.some((part) => {
    const isBeside = part.box.x >= right || part.box.x + part.box.w <= box.x
    const [from, to] = [part.box.y, part.box.y + part.box.h]
    return (
      !isBeside && part.kind !== "group" && from > box.y + near && from < bottom + tight * size.height && to > bottom
    )
  })
  return { from: beside?.text?.split("\n")[0] ?? "", isSure, box }
}

export function insideOf<Own extends Part>(parts: readonly Own[], { box }: Over): readonly Own[] {
  return parts.filter((part) => {
    const [x, y] = [part.box.x + part.box.w / 2, middleOf(part)]
    const isIn = x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h
    return isIn && part.box.w <= box.w + 1 && part.box.h <= box.h + 1
  })
}

export function cutRows<Own extends Part>(parts: readonly Own[], { height }: Sized): (readonly Own[])[] {
  const sizes = parts.flatMap((part) => (part.kind === "words" ? [part.box.h] : [])).toSorted((a, b) => a - b)
  const most = slim * (sizes[sizes.length >> 1] ?? 0)
  const slivers = parts.filter(({ kind, box }) => kind === "picture" && box.h < most && box.w < height)
  return [slivers.filter(({ box }) => box.y <= 1), slivers.filter(({ box }) => box.y + box.h >= height - 1)].filter(
    (row) => row.length >= fewestSlivers,
  )
}
