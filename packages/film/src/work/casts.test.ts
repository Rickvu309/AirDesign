import { describe, expect, it } from "vitest"
import { sceneOf } from "../film.js"
import { sampleActor, sampleFilm, sampleShot } from "../testing/sample-film.js"
import { castsOf } from "./casts.js"

describe("the things a shot needs", () => {
  it("names what did not load once, and asks for it again the next time", async () => {
    let asked = 0
    const ready = castsOf(
      async () => {
        asked++
        throw new Error("offline")
      },
      async () => {
        throw new Error("no shot")
      },
      () => undefined,
    )
    const shot = sampleShot({ actors: [sampleActor(), sampleActor({ at: 1 })] })
    const scene = sceneOf(sampleFilm({ shots: [shot] }))
    const detail = { whole: false, short: 72, passes: 2 }
    const first = await ready(scene, shot, detail)
    expect(first.missing).toEqual(["ball: Error: offline"])
    expect(first.castFor(shot.actors[0])).toBeUndefined()
    const before = asked
    await ready(scene, shot, detail)
    expect(asked).toBeGreaterThan(before)
  })
})
