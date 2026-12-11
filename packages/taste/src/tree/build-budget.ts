import { bytesOf, limits } from "@airdesign/doom"

import { BlockPropertyError } from "./property-error.js"
import { fixedFacts } from "./fixed-facts.js"

export const buildSteps = fixedFacts.blockBuildSteps

type Running = { readonly block: string; work: number; readonly limit: number }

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
  running === undefined ? counted({ block, work: 0, limit: buildSteps }, build) : build()

export function unlessSpent<T>(work: () => T, spent: T): T {
  try {
    return work()
  } catch (error) {
    if (error instanceof BuildBudgetError) return spent
    throw error
  }
}

export function stepsOf(block: string, build: () => unknown, limit: number = buildSteps) {
  const own: Running = { block, work: 0, limit }
  try {
    counted(own, build)
    return { work: own.work, refused: undefined }
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
    return { work: own.work, refused: error }
  }
}
