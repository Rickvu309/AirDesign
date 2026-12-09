import { expect, test } from "vitest"
import { strokeDash } from "./stroke-dash.js"

test("a dash scales with the stroke weight", () => {
  expect(strokeDash({ dash: "dash", weight: 2 } as never)).toEqual([6, 4])
})
