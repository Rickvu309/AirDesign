import * as doom from "@airdesign/doom"
import { expect, it, vi } from "vitest"

import * as blockProps from "./tree/index.js"
import { blockDefinitions, blockOf } from "./catalog/index.js"

vi.mock("@airdesign/doom", async (original) => {
  const real = await original<typeof doom>()
  return { ...real, resolveVariables: vi.fn(real.resolveVariables) }
})

vi.mock("./tree/block-props.js", async (original) => {
  const real = await original<typeof blockProps>()
  return { ...real, readProps: vi.fn(real.readProps) }
})

it("builds no block definition and resolves no variables at load, then builds what a lookup needs", () => {
  expect(blockDefinitions.size).toBeGreaterThan(100)
  expect(vi.mocked(doom.resolveVariables)).toHaveBeenCalledTimes(0)
  expect(vi.mocked(blockProps.readProps)).toHaveBeenCalledTimes(0)

  const bar = blockOf("bar")
  expect(bar?.name).toBe("bar")
  expect(vi.mocked(doom.resolveVariables)).toHaveBeenCalledTimes(1)
  const built = new Set(vi.mocked(blockProps.readProps).mock.calls.map(([name]) => name))
  expect([...built]).toEqual(["bar"])

  blockOf("line")
  expect(vi.mocked(doom.resolveVariables)).toHaveBeenCalledTimes(1)
})
