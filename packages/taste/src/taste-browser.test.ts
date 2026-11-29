import { expect, it, vi } from "vitest"

import { styles } from "./index.js"

const builtin = vi.hoisted(() => vi.spyOn(process, "getBuiltinModule"))

vi.mock("node:fs", () => {
  throw new Error("node:fs loaded at import")
})
vi.mock("node:path", () => {
  throw new Error("node:path loaded at import")
})
vi.mock("node:url", () => {
  throw new Error("node:url loaded at import")
})

const calls = builtin.mock.calls
builtin.mockRestore()

it("gives the browser its styles without loading a node builtin", () => {
  expect(styles.length).toBeGreaterThan(0)
  expect(calls).toEqual([])
})
