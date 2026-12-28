import type { SplitPart } from "./deck-host.js"

type Sized = { readonly width: number; readonly height: number }
type Part = Pick<SplitPart, "id" | "parent" | "box"> & {
  readonly kind: string
  readonly role?: string
  readonly text?: string | undefined
}

const [narrow, tall] = [1.6, 2.5]
const barHigh = 0.065
const [bandFrom, bandTo] = [0.03, 0.12]
const [leftmost, rightmost, rightEnd] = [0.45, 0.6, 0.85]
const [cardWide, cardHigh] = [0.85, 0.2]
const [touching, tight] = [0.0018, 0.013]
const slim = 0.4
const sameHigh = 0.25
const [iconWide, iconRoom] = [0.25, 0.15]
const fewestSlivers = 3
const spread = 0.9
const clock = /^\d{1,2}[:.]\d\d(?: ?[AaPp]\.?[Mm]\.?)?$/u
const signal = /^(?:\d{1,3} ?%?|[2-5]\.?5?G\+?|LTE\+?|H\+?|E|Vo ?LTE|Vo ?Wi-?Fi|Wi-?Fi)$/iu
const lately =
  /(?:^|[\u2022\u00b7\u2219] ?)(?:(?:just )?now|yesterday|\d{1,2} ?(?:m|min|h|hr)(?: ago)?|bay gio?|vu?a xong|hom qua|\d{1,2} ?(?:ph|phut|gio?)(?: tru?o?c)?)$/u

const isPhone = ({ width, height }: Sized) => height > narrow * width && height < tall * width
const middleOf = ({ box }: Part) => box.y + box.h / 2
const bottomOf = ({ box }: Part) => box.y + box.h
const saidIn = ({ kind, text = "" }: Part) => (kind === "group" || kind === "shape" ? "" : text)
const plain = (text: string) =>
  text.normalize("NFD").replaceAll(/\p{M}/gu, "").replaceAll(/[đĐ]/gu, "d").toLowerCase().trim()
const isLately = (part: Part) => lately.test(plain(saidIn(part)))

const isBeside = (part: Part, clock: Part) =>
  middleOf(part) > clock.box.y - clock.box.h / 2 && middleOf(part) < clock.box.y + 1.5 * clock.box.h

export function statusBar<Own extends Part>(parts: readonly Own[], size: Sized): readonly Own[] {
  if (!isPhone(size)) return []
  const top = parts.filter((part) => part.kind !== "group" && bottomOf(part) <= barHigh * size.height)
  const time = top.find((part) => clock.test(saidIn(part)) && part.box.x + part.box.w / 2 < 0.6 * size.width)
  if (time === undefined) return []
  const own = top.filter((part) => isBeside(part, time))
  const isForeign = own.some((part) => saidIn(part) !== "" && part !== time && !signal.test(saidIn(part)))
  return !isForeign && own.some(({ box }) => box.x > 0.6 * size.width) ? own : []
}

const senderIn = (part: Part | undefined) => (part?.kind === "words" ? saidIn(part).split("\n")[0]! : "")

export type Over = { readonly from: string; readonly isSure: boolean; readonly box: Part["box"] }

export function messageOver(parts: readonly Part[], size: Sized): Over | undefined {
  if (!isPhone(size)) return undefined
  const [from, to] = [bandFrom * size.height, bandTo * size.height]
  const inBand = parts.filter((part) => saidIn(part) !== "" && middleOf(part) > from && middleOf(part) < to)
  const isAtRight = ({ box }: Part) => box.x > rightmost * size.width && box.x + box.w > rightEnd * size.width
  const time = inBand.find((part) => isLately(part) && (isAtRight(part) || /[\u2022\u00b7\u2219]/u.test(saidIn(part))))
  if (time === undefined) return undefined
  const under = parts.filter(({ kind, box }) => {
    const isWide = kind !== "words" && kind !== "group" && box.w > cardWide * size.width
    const [middle, bottom] = [middleOf(time), box.y + box.h]
    return isWide && box.h < cardHigh * size.height && box.y < middle && bottom > middle
  })
  const beside = inBand
    .filter((part) => part !== time && part.box.x < leftmost * size.width)
    .toSorted((a, b) => Math.abs(middleOf(a) - middleOf(time)) - Math.abs(middleOf(b) - middleOf(time)))[0]
  const near = 0.01 * size.width
  const icons = parts.filter((part) => {
    const isLevel = beside !== undefined && part.box.y < middleOf(beside) && bottomOf(part) > middleOf(beside)
    return isLevel && part.kind !== "words" && part.kind !== "group" && part.box.w < iconWide * size.width
  })
  const below = parts.filter(({ box }) => box.y > Math.max(...[...under, time].map(bottomOf)) - near)
  const isAnother = under.some(({ box }) =>
    below.some((part) => {
      const isSameWide = Math.abs(part.box.x - box.x) < near && Math.abs(part.box.w - box.w) < 2 * near
      const isNext = part.box.x > 0 && part.box.y < box.y + 1.5 * box.h
      return isNext && isSameWide && (part.kind === "shape" || Math.abs(part.box.h - box.h) < sameHigh * box.h)
    }),
  )
  const lines = below.filter(({ kind }) => kind === "words")
  const isRow =
    beside !== undefined &&
    isAtRight(time) &&
    lines.some(({ box }) => Math.abs(box.x - beside.box.x) < near) &&
    lines.some(({ box }) => Math.abs(box.x + box.w - time.box.x - time.box.w) < near)
  if (under.length === 0) {
    if (beside === undefined || isRow) return undefined
    const isIn = parts.some(({ kind, parent, box }) => {
      const isHolder = parent >= 0 && (kind === "picture" || kind === "shape") && box.w > cardWide * size.width
      return isHolder && box.y < beside.box.y && box.y + box.h > bottomOf(beside)
    })
    const lead = parts.filter(({ kind, box }) => {
      const isLed = (kind === "shape" || kind === "picture") && box.x + box.w < beside.box.x
      const isBig = box.w > slim * iconRoom * size.width
      return isLed && isBig && box.y > from && box.y < bottomOf(beside) + beside.box.h
    })
    if (!isIn || (lead.length === 0 && beside.box.x < iconRoom * size.width)) return undefined
    return { from: senderIn(beside), isSure: false, box: around([...lead, beside, time]) }
  }
  const box = around([under.at(-1)!, ...icons])
  const [bottom, right] = [box.y + box.h, box.x + box.w]
  const reach = size.height * (under.at(-1)!.kind === "shape" ? touching : tight)
  const hasRoom = under.at(-1)!.kind === "picture" && beside !== undefined && beside.box.x > iconRoom * size.width
  const isSigned = icons.length > 0 || hasRoom || !isAtRight(time)
  const isOver = parts.some((part) => {
    const isBeside = part.box.x >= right || part.box.x + part.box.w <= box.x
    const [from, to] = [part.box.y, part.box.y + part.box.h]
    return !isBeside && part.kind !== "group" && from > box.y + near && from < bottom + reach && to > bottom
  })
  const isOnTop = parts.some(({ kind, parent, box: { y, h } }) => {
    const holder = parts.find(({ id }) => id === parent)
    const isLaid = holder?.kind === "shape" && holder.parent >= 0 && holder.box.h < box.h && holder.box.y > box.y
    return kind === "words" && isLaid && y < bottom - near && y + h > bottom + near
  })
  const isSure = isOver && !isOnTop && isSigned && !isAnother && !isRow && statusBar(parts, size).length > 0
  return { from: senderIn(beside), isSure, box }
}

function around(parts: readonly Part[]): Part["box"] {
  const [x, y] = [Math.min(...parts.map(({ box }) => box.x)), Math.min(...parts.map(({ box }) => box.y))]
  return {
    x,
    y,
    w: Math.max(...parts.map(({ box }) => box.x + box.w)) - x,
    h: Math.max(...parts.map(bottomOf)) - y,
  }
}

export function insideOf<Own extends Part>(parts: readonly Own[], { box }: Pick<Over, "box">): readonly Own[] {
  return parts.filter((part) => {
    const [x, y] = [part.box.x + part.box.w / 2, middleOf(part)]
    const isIn = x > box.x && x < box.x + box.w && y > box.y && y < box.y + box.h
    return isIn && part.box.w <= box.w + 1 && part.box.h <= box.h + 1
  })
}

export function appWordsIn(message: readonly Part[]): readonly string[] {
  const said = message.filter((part) => saidIn(part) !== "")
  const lines = said.filter(({ role }) => role !== "photo").toSorted((a, b) => middleOf(a) - middleOf(b))
  const end = lines.findLastIndex(isLately)
  let [ended, bottom] = [false, -Infinity]
  const own = lines.filter((part, at) => {
    const high = part.box.h / saidIn(part).split("\n").length
    if (at > end && bottom > -Infinity && part.box.y - bottom > spread * high) ended = true
    bottom = Math.max(bottom, bottomOf(part))
    return ended
  })
  const under = own.length === 0 ? [] : said.filter(({ role }) => role === "photo")
  return [...new Set([...own, ...under].map(saidIn))]
}

export function cutRows<Own extends Part>(parts: readonly Own[], { height }: Sized): (readonly Own[])[] {
  const sizes = parts.flatMap((part) => (part.kind === "words" ? [part.box.h] : [])).toSorted((a, b) => a - b)
  const most = slim * (sizes[sizes.length >> 1] ?? 0)
  const slivers = parts.filter(({ kind, box }) => kind === "picture" && box.h < most && box.w < height)
  return [slivers.filter(({ box }) => box.y <= 1), slivers.filter(({ box }) => box.y + box.h >= height - 1)].filter(
    (row) => row.length >= fewestSlivers,
  )
}
