import { wavFile } from "@airdesign/doom/testing"
import { expect, it, vi } from "vitest"
import { filmCopy } from "@/copy/film-copy"
import { songForAira } from "./own-song"

const sha256 = "0f".repeat(32)
const placeFilmFile = vi.hoisted(() => vi.fn())
const songStart = vi.hoisted(() => vi.fn())
vi.mock("@airdesign/live", () => ({ placeFilmFile }))
vi.mock("@airdesign/film", () => ({ songStart }))

const bytes = wavFile({ seconds: 3 })
const song = new File([bytes.slice()], 'Spring_"launch".wav', { type: "audio/wav" })
const asked = (file = song) => songForAira("deck", file, new AbortController().signal)

it("tells Aira the very call that makes the song the music", async () => {
  songStart.mockResolvedValueOnce(0)
  placeFilmFile.mockResolvedValueOnce({ ok: true, sha256, file: { kind: "sound", type: "audio/wav", seconds: 3 } })
  const given = await asked()
  expect("told" in given && given.told).toContain(
    `variables({ song: { sha256: "${sha256}", bytes: ${String(bytes.length)}, name: "Spring \\"launch\\"" } })`,
  )
})

it("says why a song can't be used, also when reading it breaks off", async () => {
  const { type, unread, unsent } = filmCopy.sound.refused
  expect(await asked(new File(["a letter to the band"], "band.mp3"))).toEqual({ refusal: type })
  songStart.mockResolvedValueOnce(null)
  expect(await asked()).toEqual({ refusal: unread })
  songStart.mockRejectedValueOnce(new DOMException("stopped", "AbortError"))
  expect(await asked()).toEqual({ refusal: unsent })
  expect(placeFilmFile).not.toHaveBeenCalled()
})
