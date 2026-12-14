import type { Kit } from "../../parts/index.js"
import { tabSize } from "../flows/index.js"

export function clearSlot(
  {
    count,
    outerWidth,
    busy,
    inset,
    pad,
    inner,
    column,
  }: { [key in "count" | "outerWidth" | "inset" | "pad" | "inner" | "column"]: number } & {
    readonly busy: readonly boolean[]
  },
  w: number,
) {
  const taken = busy.flatMap((entered, at) => (entered ? [inset + pad + at * (inner + column)] : []))
  return [
    0,
    ...Array.from({ length: count - 1 }, (_, at) =>
      Math.max(0, inset + pad + (at + 1) * inner + (at + 1 / 2) * column - w / 2),
    ),
    outerWidth - w,
  ].find((at) => at >= 0 && at + w <= outerWidth && taken.every((x) => at + w <= x || at >= x + inner))
}

export function tabRoom(
  {
    held,
    open,
    names,
    start,
    gap,
    inner,
    flush,
  }: {
    readonly held: readonly (readonly boolean[])[]
    readonly open: readonly boolean[]
    readonly names: readonly string[]
    readonly start: number
    readonly gap: number
    readonly inner: number
    readonly flush: boolean
  },
  kit: Kit,
) {
  const pitch = inner + gap
  const busyTabs = held.map((columns, index) => open[index]! && columns.some(Boolean))
  const tabShifts = held.map((columns, index) => {
    if (!busyTabs[index]) return 0
    const reach = tabSize(names[index]!, "", kit).w + kit.number("{space.300}")
    const count = columns.length
    const needs = columns.flatMap((entered, column) => {
      const centre = start + column * pitch + inner / 2
      const moves = count > 1 ? 1 - column / (count - 1) : 1
      return entered && centre < reach && moves > 0 ? [(reach - centre) / moves] : []
    })
    return Math.ceil(Math.max(0, ...needs))
  })
  const narrowing = Math.max(
    0,
    ...tabShifts.map((shift, index) => {
      const count = held[index]!.length
      return count > 1 ? shift / (count - 1) : shift > 0 ? Infinity : 0
    }),
  )
  const entered = busyTabs.map((busy) => busy && flush)
  const shifts = tabShifts.map((shift, index) => (entered[index] ? shift : 0))
  const pitchOf = (index: number) => {
    const count = held[index]!.length
    return pitch - (count > 1 ? shifts[index]! / (count - 1) : 0)
  }
  return { entered, shifts, narrowing, pitchOf }
}
