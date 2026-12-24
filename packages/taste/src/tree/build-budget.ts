import { bytesOf, limits } from "@airdesign/doom"

import { BlockPropertyError } from "./property-error.js"
import { fixedFacts } from "./fixed-facts.js"

export const buildSteps = fixedFacts.blockBuildSteps
export const drawnLayers = fixedFacts.blockDrawnLayers

type Running = { readonly block: string; work: number; limit: number; drawn: number; most: number; searched: number }

let running: Running | undefined

type CallBudget = { readonly building: () => void; readonly built: () => void }

let callNow: () => CallBudget | undefined = () => undefined

export function callBudgetsFrom(read: () => CallBudget | undefined): void {
  callNow = read
}

export class BuildBudgetError extends BlockPropertyError {
  constructor(
    block: string,
    limit: number,
    field = "block",
    note = `${block}: drawing this took more than ${limit.toLocaleString("en-US")} steps, the most one block may take. Use fewer items or shorter text, or split it into two blocks.`,
  ) {
    super(field, note)
  }
}

export class CallBudgetError extends BuildBudgetError {
  constructor(note: string) {
    super("call", 0, "block", note)
  }
}

export class DrawnAway extends Error {}

export function givenProps(block: string, raw: unknown): void {
  const size = bytesOf(JSON.stringify(raw) ?? "")
  if (size >= limits.row)
    throw new BlockPropertyError(
      "props",
      `${block}: these props are ${size.toLocaleString("en-US")} bytes, and a block holds at most ${(limits.row - 1).toLocaleString("en-US")}. Use fewer items or shorter text, or split it into two blocks.`,
    )
}

export function spendBuild(units: number): void {
  if (running === undefined) return
  running.work += units
  if (running.work > running.limit) throw new BuildBudgetError(running.block, running.limit)
}

export function layerMade(): void {
  if (running === undefined) return
  running.drawn += 1
  if (running.drawn > running.most) throw new BuildBudgetError(running.block, running.limit)
  spendBuild(1)
}

export function oneDrawing<T>(draw: () => T): T {
  const own = running
  if (own === undefined) return draw()
  const outer = own.drawn
  own.drawn = 0
  try {
    return draw()
  } finally {
    own.drawn += outer
  }
}

export function drawingUpTo<T>(most: number, draw: () => T): T {
  const own = running
  if (own === undefined) return draw()
  const was = own.most
  own.most = most
  try {
    return draw()
  } finally {
    own.most = was
  }
}

export const layersHeld = (): number => running?.most ?? drawnLayers

export function wholeDrawing(layers: number): void {
  if (running !== undefined && layers > running.most) throw new BuildBudgetError(running.block, running.limit)
}

export const stepsLeft = (): number =>
  running === undefined ? Number.POSITIVE_INFINITY : Math.max(0, running.limit - running.work)

function counted<T>(own: Running, build: () => T): T {
  const call = callNow()
  call?.building()
  const outer = running
  running = own
  try {
    return build()
  } finally {
    running = outer
    call?.built()
  }
}

export const withinBudget = <T>(block: string, build: () => T): T =>
  running === undefined
    ? counted({ block, work: 0, limit: buildSteps, drawn: 0, most: drawnLayers, searched: 0 }, build)
    : build()

export function unlessSpent<T>(work: () => T, spent: T): T {
  const own = running
  const limit = own?.limit ?? 0
  if (own !== undefined) own.limit = limit * fixedFacts.half
  try {
    return work()
  } catch (error) {
    if (error instanceof BuildBudgetError) return spent
    throw error
  } finally {
    if (own !== undefined) own.limit = limit
  }
}

export function searchApart<T>(search: () => T, spent: T): T {
  const own = running
  if (own === undefined) return search()
  const { work, limit } = own
  own.work = 0
  own.limit = Math.min(buildSteps, fixedFacts.searchStepsPerBuild - own.searched)
  try {
    return search()
  } catch (error) {
    if (error instanceof BuildBudgetError && !(error instanceof CallBudgetError)) return spent
    throw error
  } finally {
    own.searched += own.work
    own.work = work
    own.limit = limit
  }
}

export function stepsOf(block: string, build: () => unknown, limit: number = buildSteps) {
  const own: Running = { block, work: 0, limit, drawn: 0, most: drawnLayers, searched: 0 }
  try {
    counted(own, build)
    return { work: own.work, refused: undefined }
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
    return { work: own.work, refused: error }
  }
}
