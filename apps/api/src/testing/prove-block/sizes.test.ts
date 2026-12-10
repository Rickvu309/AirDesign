import { expect, it } from "vitest"
import { sizesBox } from "./sizes.js"

it("passes a block whose resize and undo bring back every field, mark and link, whatever order the undo writes them in", () => {
  expect(sizesBox("options-table")).toMatchObject({ box: "Sizes", status: "PASS" })
})
