import { expect, it } from "vitest"
import { levelOf, loudnessOf, readLoudness } from "./loudness"
import { musicLevel } from "./music"

it("reads the loudness it kept, and starts at full volume from anything else", () => {
  expect(readLoudness("0.4 muted")).toEqual({ volume: 0.4, muted: true })
  for (const kept of [null, "", "loud", "7 heard"]) expect(readLoudness(kept)).toEqual({ volume: 1, muted: false })
})

it("comes back from mute at the volume it had, and never at nothing", () => {
  const loudness = loudnessOf({ volume: 0.4, muted: false })
  loudness.press()
  expect(levelOf(loudness.get())).toBe(0)
  loudness.press()
  expect(loudness.get()).toEqual({ volume: 0.4, muted: false })
  loudness.turnTo(0)
  expect(loudness.get().muted).toBe(true)
  loudness.press()
  expect(loudness.get()).toEqual({ volume: 1, muted: false })
})

it("knows a film without music by its level or by its track", () => {
  const score = { key: 0, music: "calm", sounds: {} }
  expect(musicLevel({ score })).toBe(0.8)
  expect(musicLevel({ score: { ...score, level: { music: 0, moves: 0.8 } } })).toBe(0)
  expect(musicLevel({ score: { ...score, music: "none" } })).toBe(0)
})
