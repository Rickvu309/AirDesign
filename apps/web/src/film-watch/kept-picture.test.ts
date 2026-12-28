import { expect, it } from "vitest"
import { keptIn } from "./kept-picture"

it("keeps the picture that stood there in its own proportions until the new one is painted", () => {
  const wide = { width: 1600, height: 900 }
  expect(keptIn(wide, { width: 450, height: 800 })).toEqual([0, 274, 450, 253])
  expect(keptIn({ width: 450, height: 800 }, wide)).toEqual([547, 0, 506, 900])
  expect(keptIn(wide, { width: 1201, height: 676 })).toEqual([0, 0, 1201, 676])
})
