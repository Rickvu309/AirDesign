import { expect, it } from "vitest"
import { sweep } from "./blocks-painted.js"

it("paints compare blocks with offline fonts at their minimum and default widths", async () => {
  expect(await sweep("compare")).toEqual([])
}, 60_000)
