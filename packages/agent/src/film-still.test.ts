import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import type { DeckHost } from "./deck-host.js"
import { openFilm } from "./testing/open-film.js"

const filmed: NonNullable<DeckHost["filmed"]> = async (_deck, fold, shots) => {
  const [one, two] = doom.slidesOf(fold).map(({ id }) => id)
  const quiet = {
    faults: [],
    jumps: [],
    idle: [],
    short: [],
    tallest: 0.2,
    speaks: true,
    framed: [],
    used: 1,
    smallest: 0.1,
    nearer: 1,
    plays: [],
    sounds: [],
  }
  return {
    sheets: [{ data: "moments", shots }],
    notes: [],
    film: {
      shots: [one!, two!].map((id) => ({ id, ...quiet })),
      calm: { still: 0.3, small: 0.4, big: 0.3 },
      rests: [
        { shot: one!, beat: 1.5, seconds: 0.75 },
        { shot: one!, beat: 4, seconds: 0.1 },
        { shot: one!, beat: 7, seconds: 1 },
        { shot: two!, beat: 4, seconds: 1 },
      ],
      ending: 1,
    },
  }
}

it("says from which beat to which nothing moves, shot by shot, and carries a rest into the next shot", async () => {
  const { landed } = await openFilm({ filmed, screenshots: async () => new Map() })
  const { result, film } = await landed(`const one = insert({ kind: "shot", beats: 8 })
    const two = insert({ kind: "shot", beats: 6 })
    screenshot(); ({ one, two })`)
  expect(film.still).toEqual({
    [result.one]: ["1.5 to 3", "7 to 8"],
    [result.two]: ["0 to 1", "4 to 6"],
  })
  const slower = await landed("variables({ tempo: 60 }); screenshot()")
  expect(slower.film.still[result.one]).toEqual(["1.5 to 2.3", "7 to 8"])
})
