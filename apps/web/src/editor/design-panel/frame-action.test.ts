import type * as doom from "@airdesign/doom"
import { expect, it } from "vitest"
import { frameAction } from "./frame-action"

const frame = (fields: Readonly<Record<string, unknown>>) =>
  ({ id: "f:1", type: "frame", ...fields }) as unknown as doom.Node
const row = { mode: "row", gap: 8 }

it("offers a block's frame its detach, never Remove auto layout, which would detach it unnamed", () => {
  expect(frameAction(frame({ origin: { block: "line", props: {} }, layout: row }))).toBe("detach")
  expect(frameAction(frame({ origin: { block: "line", props: {} } }))).toBe("detach")
})

it("offers a plain auto layout frame Remove auto layout, and a fixed frame nothing", () => {
  expect(frameAction(frame({ layout: row }))).toBe("unframe")
  expect(frameAction(frame({ layout: { mode: "none" } }))).toBeNull()
  expect(frameAction(frame({}))).toBeNull()
  expect(frameAction(undefined)).toBeNull()
})
