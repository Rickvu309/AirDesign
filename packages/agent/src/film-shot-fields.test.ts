import type { FilmShot } from "@airdesign/doom"
import { expect, it } from "vitest"
import { type Photos, shotFrom } from "./film-shot-fields.js"
import { brandHex } from "./testing/deck-values-art.js"

const photos: Photos = new Map([
  ["kite", { name: "Kite", from: { media: "a".repeat(64) }, thick: 0.3, colors: [brandHex] }],
])
const wrong = (field: string, note: string): never => {
  throw new Error(`${field}: ${note}`)
}
const { shot: plain } = shotFrom({ photo: "kite", beats: 8 }, undefined, photos, wrong)
const held: FilmShot = { ...plain, freeze: 2, thaw: 4 }

it.each([
  { asked: { sound: "rise" }, stops: { freeze: 2, thaw: 4 } },
  { asked: { freeze: 3 }, stops: { freeze: 3, thaw: 4 } },
  { asked: { freeze: 5 }, stops: { freeze: 5 } },
  { asked: { beats: 3 }, stops: { freeze: 2 } },
  { asked: { freeze: null }, stops: {} },
])("keeps a pause only while it still ends inside the shot, after $asked", ({ asked, stops }) => {
  const { freeze, thaw } = shotFrom(asked, held, photos, wrong).shot
  expect({ freeze, thaw }).toEqual({ freeze: undefined, thaw: undefined, ...stops })
})
