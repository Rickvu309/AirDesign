import { expect, it } from "vitest"
import { sweep } from "./blocks-painted.js"

it("paints show blocks with offline fonts at their minimum and default widths", async () => {
  expect(await sweep("show")).toEqual([])
}, 60_000)
