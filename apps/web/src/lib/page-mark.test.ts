import { expect, it } from "vitest"
import { holdPageMark } from "./page-mark"

it("keeps a page mark while anything still holds it, and drops it with the last holder", () => {
  const marks = new Set<string>()
  const root = {
    setAttribute: (name: string) => void marks.add(name),
    removeAttribute: (name: string) => void marks.delete(name),
  }

  const menu = holdPageMark(root, "overlay-open")
  const popover = holdPageMark(root, "overlay-open")
  expect([...marks]).toEqual(["data-overlay-open"])
  menu()
  expect([...marks]).toEqual(["data-overlay-open"])
  popover()
  expect([...marks]).toEqual([])
})
