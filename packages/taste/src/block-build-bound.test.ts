import { describe, expect, it } from "vitest"

import { blockDefinitions } from "./catalog/index.js"
import { BlockPropertyError, block, formats, style } from "./index.js"
import { capsOf } from "./testing/caps.js"
import { BuildBudgetError, buildSteps } from "./tree/index.js"
import { stepsOf } from "./tree/testing.js"

const { theme } = style("consulting")!
const { size } = formats[0]!
const heldMs = 3_000
const waitedMs = 15_000

const held = (name: string, what: string, build: () => void) => {
  const started = performance.now()
  const before = process.threadCpuUsage()
  build()
  const { user, system } = process.threadCpuUsage(before)
  const ms = Math.round((user + system) / 1000)
  const waited = Math.round(performance.now() - started)
  expect(ms, `${name} with ${what} held the thread ${String(ms)} ms`).toBeLessThan(heldMs)
  expect(waited, `${name} with ${what} took ${String(waited)} ms on the clock`).toBeLessThan(waitedMs)
}

const refusalOf = (name: string) => (field: string, value: unknown) => {
  let said: string | undefined
  const amount = Array.isArray(value)
    ? `${String(value.length)} items`
    : `${String(JSON.stringify(value).length)} bytes`
  held(name, `${field} at ${amount}`, () => {
    try {
      block(name, { [field]: value }, { theme, size })
    } catch (error) {
      if (!(error instanceof BlockPropertyError)) said = String(error)
      else if (!(error instanceof BuildBudgetError) && (error.field.startsWith(field) || error.field === "props"))
        said = error.message
    }
  })
  return said
}

describe("every block builds at the caps of its own props inside the build budget", () => {
  for (const definition of blockDefinitions.values())
    it(definition.name, { timeout: 120_000 }, () => {
      for (const { name, props } of capsOf(definition.props, refusalOf(definition.name))) {
        let counted: ReturnType<typeof stepsOf> | undefined
        held(definition.name, name, () => {
          counted = stepsOf(definition.name, () => block(definition.name, props, { theme, size }))
        })
        const { work, refused } = counted!
        if (refused instanceof BuildBudgetError) expect(refused.message.startsWith(`${definition.name}: `)).toBe(true)
        else expect(work, `${definition.name} with ${name} took ${String(work)} steps`).toBeLessThan(buildSteps * 0.6)
      }
    })
})
