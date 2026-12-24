import { block } from "@airdesign/taste"

import { blockProving } from "@airdesign/taste/testing"
import { type Box, type Deck, type Fault, heldMs, type Schema, answered, stalled, threadMs, verdict } from "./shared.js"

const { capsOf } = blockProving.caps
const { BlockPropertyError, BuildBudgetError, buildSteps, stepsOf } = blockProving.budget

const stop = Symbol("stop")

export function boundBox(name: string, schema: Schema, deck: Deck): Box {
  const faults: Fault[] = []
  let slowest = { ms: 0, what: "" }
  let most = { steps: 0, what: "" }
  const timed = (what: string, props: object) => {
    let counted: ReturnType<typeof stepsOf> | undefined
    let broke: string | undefined
    const { ms } = threadMs(() => {
      try {
        counted = stepsOf(name, () => block(name, props, deck))
      } catch (error) {
        broke = String(error)
      }
    })
    if (ms > slowest.ms) slowest = { ms, what }
    if (ms >= heldMs) {
      stalled(name, what, ms)
      faults.push({ what: `${what} held the thread ${String(ms)} ms`, input: props })
      throw stop
    }
    if (counted !== undefined && counted.work > most.steps) most = { steps: counted.work, what }
    if (counted?.refused === undefined && counted !== undefined && counted.work >= buildSteps * 0.6)
      faults.push({
        what: `${what} drew in ${counted.work.toLocaleString("en-US")} steps, past 60% of the budget`,
        input: props,
      })
    if (counted?.refused instanceof BuildBudgetError && !counted.refused.message.startsWith(`${name}:`))
      faults.push({ what: `${what} was refused by the budget without naming ${name}`, input: props })
    return { counted, broke }
  }
  const refusal = (field: string, value: unknown) => {
    const amount = Array.isArray(value)
      ? `${String(value.length)} items`
      : `${String(JSON.stringify(value).length)} bytes`
    const { counted, broke } = timed(`${field} at ${amount}`, { [field]: value })
    const refused = counted?.refused
    answered(name, field, value, () => {
      if (broke !== undefined) return { kind: "broke", note: broke }
      return refused === undefined
        ? { kind: "drawn" }
        : { kind: "refused", field: refused.field, note: refused.message }
    })
    if (broke !== undefined) return broke
    return refused instanceof BlockPropertyError && (refused.field.startsWith(field) || refused.field === "props")
      ? refused.message
      : undefined
  }
  let cases: ReturnType<typeof capsOf> = []
  try {
    cases = capsOf(schema, refusal)
    for (const { name: what, props } of cases) timed(what, props)
  } catch (error) {
    if (error !== stop) throw error
  }
  return verdict(
    "Bound",
    `${String(cases.length)} builds at caps`,
    faults,
    `${String(cases.length)} builds at caps; slowest ${String(slowest.ms)} ms (${slowest.what}); most steps ${most.steps.toLocaleString("en-US")} of ${buildSteps.toLocaleString("en-US")} (${most.what})`,
  )
}
