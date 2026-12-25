import { describe, expect, it } from "vitest"

import { keptStudios, studioKey } from "./kept-studios.js"

const picture = (letter: string) => ({ asset: letter.repeat(1000) })

describe("the studios one process keeps", () => {
  it("names a scene the same whatever order its keys come in, and apart when a value or a list's order differs", () => {
    const scene = { camera: { azimuth: 1, elevation: 2 }, parts: [{ name: "A", at: [1, 2] }, { name: "B" }] }
    const turned = { parts: [{ at: [1, 2], name: "A" }, { name: "B" }], camera: { elevation: 2, azimuth: 1 } }
    expect(studioKey(turned)).toBe(studioKey(scene))
    expect(JSON.parse(studioKey(turned))).toEqual(scene)
    expect(studioKey({ ...scene, parts: scene.parts.toReversed() })).not.toBe(studioKey(scene))
    expect(studioKey({ ...scene, camera: { azimuth: 1, elevation: 3 } })).not.toBe(studioKey(scene))
  })

  it("lets go of the one read longest ago once their bytes pass the bound", () => {
    const kept = keptStudios(2_100)
    kept.keep("a", picture("a"))
    kept.keep("b", picture("b"))
    expect(kept.get("a")).toEqual(picture("a"))
    kept.keep("c", picture("c"))
    expect(["a", "b", "c"].map((key) => kept.get(key) !== undefined)).toEqual([true, false, true])
  })

  it("holds many small ones, and never one past the bound", () => {
    const kept = keptStudios(2_100)
    const names = Array.from({ length: 50 }, (_, at) => String(at))
    for (const name of names) kept.keep(name, { asset: name })
    expect(names.every((name) => kept.get(name) !== undefined)).toBe(true)
    kept.keep("large", { asset: "x".repeat(3_000) })
    expect(kept.get("large")).toBeUndefined()
  })
})
