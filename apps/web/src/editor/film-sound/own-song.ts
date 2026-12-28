import * as doom from "@airdesign/doom"
import { placeFilmFile } from "@airdesign/live"
import { useEffect, useRef, useState } from "react"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import type { AnyFilm } from "@/film-read/read-film"
import { lengthOf } from "@/film-watch/film-time"
import { useDoomSlice } from "@/lib/doom-slice"
import { isSong } from "@/lib/song-file"
import type { EditorClient } from "../deck-session/index"
import { musicLevel, musicWrites, songIn, songWrites, usualLevel } from "./music"

const words = filmCopy.sound
const longest = 40

export type Music = {
  readonly song: string | null
  readonly adding: string | null
  readonly turn: (level: number) => void
  readonly take: (file: File) => void
  readonly stop: () => void
  readonly takeOut: () => void
}

export function songName(file: string): string {
  const name = file
    .replace(/\.[^.]+$/u, "")
    .replaceAll("_", " ")
    .trim()
  return name === "" ? words.unnamed : [...name].slice(0, longest).join("").trim()
}

const refusalOf = (why: string) =>
  why === "codec" ? words.refused.unread : (words.refused[why as keyof typeof words.refused] ?? words.refused.unsent)

const nameIn = (view: doom.Doom) => {
  const song = songIn(view)
  return song === undefined ? null : (song.name ?? words.unnamed)
}

const partOf = (file: File) => async (at: number, bytes: number) =>
  new Uint8Array(await file.slice(at, at + bytes).arrayBuffer())

type Placed = { readonly media: string; readonly from: number; readonly seconds: number } | { readonly refusal: string }

async function placedSong(deck: string, file: File, seconds: number, signal: AbortSignal): Promise<Placed> {
  const read = await doom.readFilmFile(file.size, partOf(file))
  if (typeof read === "string") return { refusal: refusalOf(read) }
  if (read.kind !== "sound" || read.type === "audio/ogg") return { refusal: words.refused.type }
  const { songStart } = await import("@airdesign/film")
  const from = await songStart(file, seconds, signal)
  if (from === null) return { refusal: words.refused.unread }
  const placed = await placeFilmFile(deck, file, signal)
  return placed.ok ? { media: placed.sha256, from, seconds: read.seconds } : { refusal: refusalOf(placed.refusal) }
}

export async function songForAira(
  deck: string,
  file: File,
  signal: AbortSignal,
): Promise<{ readonly told: string } | { readonly refusal: string }> {
  const placed = await placedSong(deck, file, 0, signal).catch(() => ({ refusal: words.refused.unsent }))
  if ("refusal" in placed) return placed
  const song = `{ sha256: "${placed.media}", bytes: ${String(file.size)}, name: ${JSON.stringify(songName(file.name))} }`
  return {
    told: `This is a song of ${String(Math.round(placed.seconds))} seconds. It is already in the video's files. variables({ song: ${song} }) makes it the video's music, starting at a good part by itself. The app has told them about the rights.`,
  }
}

type Given = {
  readonly client: EditorClient
  readonly deck: string
  readonly film: AnyFilm | null
  readonly say: (text: string) => void
}

export function useMusic({ client, deck, film, say }: Given): Music {
  const song = useDoomSlice(client, nameIn)
  const [adding, setAdding] = useState<string | null>(null)
  const coming = useRef<AbortController | null>(null)
  const wasOff = useRef(false)
  const latest = useRef(film)
  useEffect(() => {
    latest.current = film
  })
  const stop = () => {
    coming.current?.abort()
    coming.current = null
    setAdding(null)
  }
  useEffect(
    () => () => {
      coming.current?.abort()
      coming.current = null
    },
    [client],
  )

  async function bring(file: File, name: string, signal: AbortSignal): Promise<string | null> {
    const shown = latest.current
    const seconds = shown === null ? null : lengthOf(shown) / shown.fps
    const placed = await placedSong(deck, file, seconds ?? 0, signal)
    if ("refusal" in placed) return placed.refusal
    signal.throwIfAborted()
    const now = latest.current
    const level = now === null || musicLevel(now) > 0 ? [] : musicWrites(client.view(), usualLevel)
    const from = seconds === null ? {} : { from: placed.from }
    const own = { media: placed.media, at: 0, gain: 1, name, ...from }
    if (!client.push([...songWrites(client.view(), own), ...level]).ok) return words.refused.unsent
    wasOff.current = level.length > 0
    return null
  }

  const take = (file: File) => {
    stop()
    if (!isSong(file)) {
      toast.refusal(words.refused.type)
      return
    }
    const [name, own] = [songName(file.name), new AbortController()]
    coming.current = own
    setAdding(name)
    say(words.adding(name))
    bring(file, name, own.signal).then(
      (refusal) => {
        if (coming.current !== own) return
        stop()
        toast.refusal(refusal ?? words.taken(name))
      },
      () => {
        if (coming.current !== own) return
        stop()
        toast.refusal(words.refused.unsent)
      },
    )
  }

  return {
    ...{ song, adding, take, stop },
    turn: (level) => void client.push(musicWrites(client.view(), level)),
    takeOut: () => {
      const view = client.view()
      client.push([...songWrites(view, null), ...(wasOff.current ? musicWrites(view, 0) : [])])
    },
  }
}
