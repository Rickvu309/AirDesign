import * as doom from "@airdesign/doom"

import { mostWork, spend, type SvgSheet, type Tag, tagged } from "./svg-sheet.js"
import { threadMs } from "./thread-ms.js"

type Ends = Parameters<typeof doom.offsetPath>[2]
type Cut = { readonly keep?: "inside" | "outside"; readonly lines?: boolean }

const close = 0.15
const mostGuessed = mostWork / 20
const worthTelling = 20

export function step<T>(sheet: SvgSheet, tag: Tag, work: () => T): T {
  const from = threadMs()
  sheet.work = 0
  const made = work()
  const spent = threadMs() - from
  if (spent > Math.max(worthTelling, 1.2 * sheet.slowest)) {
    sheet.slowest = spent
    sheet.at.slowest?.(`${tagged(tag)} (${String(Math.ceil(spent))} ms of drawing)`)
  }
  return made
}

const spending = (sheet: SvgSheet, tag: Tag) => (work: number) => spend(sheet, tag, work)

export function cutPath(sheet: SvgSheet, tag: Tag, d: string, clip: string, how: Cut = {}): string {
  return doom.clipPath(d, clip, { ...how, tolerance: close, spend: spending(sheet, tag) })
}

export function joined(sheet: SvgSheet, tag: Tag, operation: doom.PathOperation, paths: readonly string[]): string {
  return doom.combinePaths(operation, paths, close, spending(sheet, tag))
}

export function widened(sheet: SvgSheet, tag: Tag, d: string, width: number, ends: Ends): string {
  const tolerance = Math.min(4 * close, Math.max(close, width / 150))
  return doom.offsetPath(d, width / 2, { ...ends, ribbons: true, tolerance, spend: spending(sheet, tag) })
}

class Unsettled extends Error {}

export function guessing(): (one: string, two: string) => boolean {
  let spent = 0
  const guess = (work: number) => {
    spent += work
    if (spent > mostGuessed) throw new Unsettled("Too much to compare.")
  }
  return (one, two) => {
    try {
      return doom.clipPath(one, two, { tolerance: close, spend: guess }) !== ""
    } catch (error) {
      if (error instanceof Unsettled) return true
      throw error
    }
  }
}
