import { expect, it } from "vitest"
import type * as doom from "@airdesign/doom"
import type { PanelGradient } from "@/design/panel"
import { doomPaintOf, fillWrite, shownFill } from "./design-values"

it("gives a newly picked image the fit that shows all of it, and keeps the fit of the image it already shows", () => {
  const asset = "a".repeat(64)
  expect(doomPaintOf({ image: asset }, undefined)).toEqual({ kind: "image", asset, fit: "fit" })
  const kept = { kind: "image", asset, fit: "fill" } as const
  expect(doomPaintOf({ image: asset }, kept)).toBe(kept)
})

it("keeps an exact angle, stop and opacity when a person changes only a color", () => {
  const slant: doom.Paint = {
    kind: "gradient",
    shape: "linear",
    angle: 33.7,
    stops: [
      { at: 1 / 3, color: { var: "text" }, opacity: 1 / 3 },
      { at: 1, color: { var: "text" } },
    ],
  }
  const { gradient: shown } = shownFill([slant]) as { readonly gradient: PanelGradient }
  const stops = shown.stops.map((stop) => ({ ...stop, color: { var: "accent1" } }))
  expect(fillWrite([slant], { gradient: { ...shown, stops } })).toEqual([
    { ...slant, stops: slant.stops.map((stop) => ({ ...stop, color: { var: "accent1" } })) },
  ])
})
