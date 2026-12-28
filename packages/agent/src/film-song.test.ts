import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import type { DeckHost } from "./deck-host.js"
import { openFilm } from "./testing/open-film.js"

const media = "0f".repeat(32)
const given = (more = "") => `variables({ song: { sha256: "${media}", bytes: 4000, name: "Launch"${more} } })`
const kept: DeckHost["songs"] = async () => ({ ok: true, seconds: 90 })
const tracks = (fold: doom.Doom) => doom.songsOf(doom.propOf(doom.deckNode(fold), "film"))

it("puts a person's own song in the place of the music, tells of it, and takes it out", async () => {
  const { landed, fold } = await openFilm({ songs: kept })
  await landed('variables({ music: "none", level: { music: 0 } })')
  const { result } = await landed(given(", from: 12.5"))
  expect(result).toMatchObject({ song: { name: "Launch", from: 12.5 }, level: { music: 0.8 } })
  expect(result.music).toBeUndefined()
  expect(tracks(fold())).toEqual([["song", { media, at: 0, gain: 1, name: "Launch", from: 12.5 }]])
  expect((await landed("get()")).result.song).toEqual({ name: "Launch", from: 12.5 })
  await landed('variables({ music: "none" })')
  expect(tracks(fold())).toHaveLength(1)
  expect((await landed("variables({ song: null })")).result.song).toBeUndefined()
  expect(tracks(fold())).toEqual([])
  await landed(given())
  expect((await landed('variables({ music: "midnight" })')).result).toMatchObject({ music: "midnight" })
  expect(tracks(fold())).toEqual([])
})

it("changes the start and the name of the song that is there", async () => {
  const { landed, fold } = await openFilm({ songs: kept })
  await landed(given())
  await landed("variables({ song: { from: 20 } })")
  await landed('variables({ song: { name: "Anthem" } })')
  expect(tracks(fold())).toEqual([["song", { media, at: 0, gain: 1, name: "Anthem", from: 20 }]])
})

it("says how to send a song that is not here yet, and changes nothing until it is", async () => {
  const send = { url: "https://store.test/1", headers: { "content-length": "4000", "if-none-match": "*" } }
  const { landed, fold } = await openFilm({ songs: async () => ({ ok: true, send }) })
  const { result } = await landed(given())
  expect(result.send).toBe(`curl -sS -f -X PUT -H 'if-none-match: *' --data-binary @song.mp3 'https://store.test/1'`)
  const first = await landed(`${given()}\nget().shots.length`)
  expect(first.note).toContain("not in the film yet")
  expect(first.note).toContain("--data-binary @song.mp3")
  expect(tracks(fold())).toEqual([])
})

it.each([
  ["a name in place of the file", 'variables({ song: "Launch" })', "SHA-256"],
  ["a song and a music at once", `variables({ music: "calm", song: { sha256: "${media}", bytes: 1 } })`, "not both"],
  ["a start after the song's end", given(", from: 90"), "90 seconds long"],
  ["a field it does not know", given(", loud: 2"), "loud"],
])("refuses %s, and says what to give", async (_, script, says) => {
  const { run } = await openFilm({ songs: kept })
  const answer = await run(script)
  expect(answer.ok).toBe(false)
  expect(JSON.stringify(answer)).toContain(says)
})

it("passes on why a song can't be kept", async () => {
  const note = "This song is longer than 10 minutes."
  const { run } = await openFilm({ songs: async () => ({ ok: false, refusal: "length", note }) })
  expect(await run(given())).toMatchObject({ ok: false, note: expect.stringContaining(note) })
})
