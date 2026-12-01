import { expect, it } from "vitest"
import { sweep } from "./blocks-painted.js"

it("paints explain blocks with offline fonts at their minimum and default widths", async () => {
  expect(await sweep("explain")).toEqual([])
}, 60_000)
