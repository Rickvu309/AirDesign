import { expect, it, vi } from "vitest"
import * as z from "zod/v4"

import { airaPlanTool, airaTools } from "./index.js"

vi.mock("zod/v4", async (original) => {
  const real = await original<typeof z>()
  return { ...real, toJSONSchema: vi.fn(real.toJSONSchema) }
})

it("builds no tool schema at load, then each one once when it is read", () => {
  expect(airaTools.length).toBeGreaterThan(2)
  expect(vi.mocked(z.toJSONSchema)).toHaveBeenCalledTimes(0)

  expect(airaPlanTool.input_schema).toMatchObject({ type: "object" })
  expect(vi.mocked(z.toJSONSchema)).toHaveBeenCalledTimes(1)
  expect(airaPlanTool.input_schema).toBe(airaPlanTool.input_schema)
  expect(vi.mocked(z.toJSONSchema)).toHaveBeenCalledTimes(1)

  JSON.stringify(airaTools)
  expect(vi.mocked(z.toJSONSchema)).toHaveBeenCalledTimes(airaTools.length)
})
