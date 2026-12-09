import { expect, it } from "vitest"
import { designCopy } from "@/copy/design-copy"
import { clearedValues, ownValueKinds } from "./own-values"

it("names each kind of value a deck holds once, in one fixed order whatever order the map holds, and clears every name", () => {
  const values = {
    "radius.card": 14,
    "gap.group": 32,
    "inset.card": 20,
    "part.card.radius": 14,
    "color.series.7": "accent2",
  }
  expect(ownValueKinds(values)).toEqual(["corners", "spacing", "colors", "block parts"])
  expect(ownValueKinds({ "gap.group": 32, "radius.card": 14 })).toEqual(["corners", "spacing"])
  expect(designCopy.ownValues.summary(ownValueKinds(values))).toBe("Own corners, spacing, colors, and block parts")
  expect(designCopy.ownValues.summary(["corners"])).toBe("Own corners")
  expect(designCopy.ownValues.summary([])).toBe("Own values")
  expect(clearedValues(values)).toEqual({
    "radius.card": null,
    "gap.group": null,
    "inset.card": null,
    "part.card.radius": null,
    "color.series.7": null,
  })
})
