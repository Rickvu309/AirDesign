import { expect, it } from "vitest"
import { sweep } from "./blocks-painted.js"

it("paints plan blocks with offline fonts at their minimum and default widths", async () => {
  expect(await sweep("plan")).toEqual([])
}, 60_000)
