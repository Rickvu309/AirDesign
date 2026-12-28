import type { SplitPart } from "./deck-host.js"

type Sized = { readonly width: number; readonly height: number }
type Part = Pick<SplitPart, "id" | "parent" | "box"> & { readonly kind: string; readonly text?: string | undefined }

const [narrow, tall] = [1.6, 2.5]
const barHigh = 0.065
const [bandFrom, bandTo] = [0.045, 0.12]
const [leftmost, rightmost] = [0.45, 0.75]
const slim = 0.4
const fewestSlivers = 3
const clock = /^\d{1,2}[:.]\d\d(?: ?[AaPp]\.?[Mm]\.?)?$/u
const lately = /^(?:now|just now|\d{1,2} ?m(?:in)?(?: ago)?)$/iu

const isPhone = ({ width, height }: Sized) => height > narrow * width && height < tall * width
const middleOf = ({ box }: Part) => box.y + box.h / 2

export function statusBar<Own extends Part>(parts: readonly Own[], size: Sized): readonly Own[] {
  if (!isPhone(size)) return []
  const top = parts.filter(({ box }) => box.y + box.h <= barHigh * size.height)
  const isClock = ({ kind, text, box }: Part) =>
    kind === "words" && clock.test(text ?? "") && box.x + box.w / 2 < 0.6 * size.width
  const isRight = ({ box }: Part) => box.x > 0.6 * size.width
  return top.some(isClock) && top.some(isRight) ? top : []
}

export function bandOf(parts: readonly Part[], size: Sized): string | undefined {
  if (!isPhone(size)) return undefined
  const [from, to] = [bandFrom * size.height, bandTo * size.height]
  const inBand = parts.filter((part) => part.kind === "words" && middleOf(part) > from && middleOf(part) < to)
  const time = inBand.find(({ text, box }) => lately.test(text ?? "") && box.x > rightmost * size.width)
  if (time === undefined) return undefined
  const beside = inBand
    .filter(({ box }) => box.x < leftmost * size.width)
    .toSorted((a, b) => Math.abs(middleOf(a) - middleOf(time)) - Math.abs(middleOf(b) - middleOf(time)))[0]
  return beside?.text ?? ""
}

export function cutRows<Own extends Part>(parts: readonly Own[], { height }: Sized): (readonly Own[])[] {
  const sizes = parts.flatMap((part) => (part.kind === "words" ? [part.box.h] : [])).toSorted((a, b) => a - b)
  const most = slim * (sizes[sizes.length >> 1] ?? 0)
  const slivers = parts.filter(({ kind, box }) => kind === "picture" && box.h < most && box.w < height)
  return [slivers.filter(({ box }) => box.y <= 1), slivers.filter(({ box }) => box.y + box.h >= height - 1)].filter(
    (row) => row.length >= fewestSlivers,
  )
}
