import { expect, it } from "vitest"
import { sweep } from "./blocks-painted.js"

it("paints prove blocks with offline fonts at their minimum and default widths", async () => {
  expect(await sweep("prove")).toEqual([])
}, 60_000)
