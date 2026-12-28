import { readStoredPicture } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"

import { told } from "./answer.js"
import type { SongAsk } from "./deck-host.js"
import { type Fields, only, wideOf, wrongIn } from "./film-photos.js"
import type { OperationContext } from "./operation.js"
import { sending } from "./sending.js"

const longestName = 80
const howToAsk =
  "Give the song as { sha256, bytes, name }: the SHA-256 of an MP3, M4A or WAV as 64 small hex letters and its size in bytes, as shasum -a 256 and wc -c print them. { from, name } alone changes the song the film has, and null takes it out."

const songsIn = (view: doom.Doom) => doom.songsOf(wideOf(view))

export function songIn(view: doom.Doom) {
  const song = songsIn(view)[0]?.[1]
  if (song === undefined) return undefined
  const { name, from } = song
  return { ...(name === undefined ? {} : { name }), ...(from === undefined ? {} : { from }) }
}

const withoutSongs = (view: doom.Doom): Fields =>
  Object.fromEntries(songsIn(view).map(([id]) => [`track.${id}`, null] as const))

function loudAgain(view: doom.Doom): Fields {
  const wide = wideOf(view)
  return {
    ...(wide?.music === "none" ? { music: null } : {}),
    ...(wide?.["level.music"] === 0 ? { "level.music": null } : {}),
  }
}

function fileOf(sha256: unknown, bytes: unknown): SongAsk | undefined {
  const file = readStoredPicture(sha256)
  if (file === undefined || typeof bytes !== "number" || !Number.isSafeInteger(bytes) || bytes < 1) return undefined
  return { sha256: file, bytes }
}

export async function songAsked(at: OperationContext, song: unknown, music: unknown) {
  if (song === null || (song === undefined && music !== undefined && music !== "none"))
    return { entries: withoutSongs(at.view) }
  if (song === undefined) return { entries: {} }
  const wrong = wrongIn(at)
  if (typeof song !== "object") return wrong("song", howToAsk)
  if (music !== undefined) return wrong("music", "Give a song or music, not both: the song takes the music's place.")
  only(at, song as Fields, ["sha256", "bytes", "name", "from"], "A song")
  const { sha256, bytes, name, from } = song as Fields
  const held = songsIn(at.view)[0]?.[1]
  const isHeld = held !== undefined && sha256 === undefined && bytes === undefined
  const file = fileOf(sha256, bytes)
  if (!isHeld && file === undefined) return wrong("song", howToAsk)
  if (name !== undefined && (typeof name !== "string" || name.trim() === "" || name.length > longestName))
    return wrong("song.name", `Give the song's name, up to ${String(longestName)} letters.`)
  if (from !== undefined && !(typeof from === "number" && from >= 0))
    return wrong("song.from", "Give the second of the song to start at. Leave it out for a good part.")
  const asked = {
    ...(name === undefined ? {} : { name: name.trim() }),
    ...(from === undefined ? {} : { from }),
  }
  if (file === undefined) return { entries: { ...withoutSongs(at.view), "track.song": { ...held, ...asked } } }
  if (at.songs === undefined) return wrong("song", "This server keeps no songs.")
  const kept = await at.songs(file)
  if (!kept.ok) return at.refuse(told(false, { ...kept, field: "song" }))
  if ("send" in kept) {
    const send = sending(kept.send, "song.mp3")
    at.noted(() => [
      `The song is not in the film yet. Run this on the machine that has the file, with its real name in place of song.mp3, then run only variables({ song }) again: ${send}`,
    ])
    return { entries: {}, send }
  }
  if (typeof from === "number" && from >= kept.seconds)
    return wrong(
      "song.from",
      `The song is ${String(Math.round(kept.seconds))} seconds long. Give a second before its end, or leave it out for a good part.`,
    )
  const next = { media: file.sha256, at: 0, gain: 1, ...asked }
  return { entries: { ...withoutSongs(at.view), ...loudAgain(at.view), "track.song": next } }
}
