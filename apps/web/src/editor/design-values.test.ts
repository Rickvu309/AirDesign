import { expect, it } from "vitest"
import { doomPaintOf } from "./design-values"

it("gives a newly picked image the fit that shows all of it, and keeps the fit of the image it already shows", () => {
  const asset = "a".repeat(64)
  expect(doomPaintOf({ image: asset }, undefined)).toEqual({ kind: "image", asset, fit: "fit" })
  const kept = { kind: "image", asset, fit: "fill" } as const
  expect(doomPaintOf({ image: asset }, kept)).toBe(kept)
})
