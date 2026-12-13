import { pathLimit, propOf } from "@airdesign/doom"
import { shapes } from "@airdesign/taste"
import { expect, it } from "vitest"
import { canvas } from "./testing/draw-canvas.js"

it("finds the face parts and places each as editable paths", async () => {
  const { draw, run } = await canvas()
  const eye = await run('shapes({ query: "eye", category: "face" })')
  expect(eye.fields.result).toMatchObject(expect.arrayContaining([expect.objectContaining({ kind: "eye" })]))
  const parts = shapes("", "face", Infinity)
  expect(parts.length).toBeGreaterThanOrEqual(25)
  const paths = parts.map(({ kind }, i) => ({
    shape: { kind, at: [70 + (i % 5) * 138, 60 + Math.floor(i / 5) * 120], size: 95 },
    name: kind,
  }))
  const layers = await draw(paths)
  for (const { kind } of parts)
    expect(
      layers.some((layer) => layer.name === kind),
      kind,
    ).toBe(true)
  for (const layer of layers) expect(propOf(layer, "geometry")).toMatchObject({ kind: "path" })
})

it("saves dense bristles and freckles even at the smallest print sizes", async () => {
  const { draw } = await canvas()
  const layers = await draw([
    { shape: { kind: "freckles", at: [80, 81], size: 14, count: 32, turn: 17 } },
    { shape: { kind: "stubble", at: [80, 103], size: 14, count: 70, turn: 17 } },
  ])
  for (const layer of layers) {
    const geometry = propOf(layer, "geometry")
    if (geometry?.kind !== "path") throw new Error("Expected an editable path")
    expect(geometry.d.length).toBeLessThanOrEqual(pathLimit)
  }
})
