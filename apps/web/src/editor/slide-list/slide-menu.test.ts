import { expect, it } from "vitest"
import { slideMenuKeys } from "./slide-menu"

it("shows each slide menu row's key apart from its words", () => {
  for (const row of Object.values(slideMenuKeys)) expect(row.shown).not.toBe(row.label)
})
