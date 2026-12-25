import { describe, expect, it } from "vitest"
import type { Film } from "../film.js"
import { sampleFilm, sampleShot } from "../testing/sample-film.js"
import { piecesOf } from "./pieces.js"

const quality = { width: 1920, height: 1080, passes: 64, codec: "avc1.640033", bitsPerPixel: 0.35, letters: "" }
const first = sampleShot({ id: "first", beats: 5 })
const second = sampleShot({ id: "second", beats: 9, ground: "rgb(255, 107, 26)" })
const film = sampleFilm({ shots: [first, second] })

const keysOf = async (changed: Film, settings = quality) => {
  const keys = new Map<string, string[]>()
  for (const { key, shot } of await piecesOf(changed, settings)) keys.set(shot.id, [...(keys.get(shot.id) ?? []), key])
  return keys
}

describe("which pieces of a film must be drawn again", () => {
  it("redraws nothing when shots change places", async () => {
    const before = await keysOf(film)
    const after = await keysOf({ ...film, shots: [second, first] })
    expect(after.get("first")).toEqual(before.get("first"))
    expect(after.get("second")).toEqual(before.get("second"))
  })

  it("redraws only the shot that changed", async () => {
    const before = await keysOf(film)
    const after = await keysOf({ ...film, shots: [{ ...first, ground: "rgb(17, 119, 51)" }, second] })
    expect(after.get("second")).toEqual(before.get("second"))
    for (const key of after.get("first") ?? []) expect(before.get("first")).not.toContain(key)
  })

  it("redraws the shots that use a changed picture, and no other", async () => {
    const before = await keysOf(film)
    const [ball] = film.material
    const added = { ...ball!, id: "cup", cut: "cup-picture" }
    expect(await keysOf({ ...film, material: [ball!, added] })).toEqual(before)
    const recut = await keysOf({ ...film, material: [{ ...ball!, cut: "another-picture" }] })
    expect(recut.get("first")).not.toEqual(before.get("first"))
  })

  it("keeps each size apart", async () => {
    const small = await keysOf(film, { ...quality, width: 1280, height: 720 })
    expect(small.get("first")).not.toEqual((await keysOf(film)).get("first"))
  })

  it("keeps films with other lettering apart", async () => {
    const lettered = await keysOf(film, { ...quality, letters: "another-face" })
    expect(lettered.get("first")).not.toEqual((await keysOf(film)).get("first"))
  })

  it("covers every frame once, in pieces of at most two seconds", async () => {
    let next = 0
    for (const { at, frames } of await piecesOf(film, quality)) {
      expect(at).toBe(next)
      expect(frames).toBeLessThanOrEqual(film.fps * 2)
      next = at + frames
    }
  })
})
