import { expect, it } from "vitest"
import { sweep } from "./blocks-painted.js"

it("paints state blocks with offline fonts at their minimum and default widths", async () => {
  expect(await sweep("state")).toEqual([])
}, 60_000)
