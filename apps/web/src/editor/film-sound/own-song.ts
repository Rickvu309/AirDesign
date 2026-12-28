import * as doom from "@airdesign/doom"
import { placeFilmFile } from "@airdesign/live"
import { useEffect, useRef, useState } from "react"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import type { AnyFilm } from "@/film-read/read-film"
import { lengthOf } from "@/film-watch/film-time"
import { useDoomSlice } from "@/lib/doom-slice"
import type { EditorClient } from "../deck-session/index"
import { musicLevel, musicWrites, songIn, songWrites, usualLevel } from "./music"

const words = filmCopy.sound
const longest = 80

export type Music = {
  readonly song: string | null
  readonly adding: string | null
  readonly turn: (level: number) => void
  readonly take: (file: File) => void
  readonly stop: () => void
  readonly takeOut: () => void
}

export const isSong = ({ type, name }: Pick<File, "type" | "name">): boolean =>
  type.startsWith("audio/") || /\.(?:mp3|m4a|wav)$/iu.test(name)

export function songName(file: string): string {
  const name = file
    .replace(/\.[^.]+$/u, "")
    .replaceAll("_", " ")
    .trim()
  return name === "" ? words.unnamed : name.slice(0, longest).trim()
}

const refusalOf = (why: string) =>
  why === "codec" ? words.refused.unread : (words.refused[why as keyof typeof words.refused] ?? words.refused.unsent)

const nameIn = (view: doom.Doom) => {
  const song = songIn(view)
  return song === undefined ? null : (song.name ?? words.unnamed)
}

const partOf = (file: File) => async (at: number, bytes: number) =>
  new Uint8Array(await file.slice(at, at + bytes).arrayBuffer())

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
    const read = await doom.readFilmFile(file.size, partOf(file))
    if (typeof read === "string") return refusalOf(read)
    if (read.kind !== "sound" || read.type === "audio/ogg") return words.refused.type
    const { songStart } = await import("@airdesign/film")
    const shown = latest.current
    const seconds = shown === null ? null : lengthOf(shown) / shown.fps
    const from = await songStart(file, seconds ?? 0, signal)
    if (from === null) return words.refused.unread
    const placed = await placeFilmFile(deck, file, signal)
    if (!placed.ok) return refusalOf(placed.refusal)
    signal.throwIfAborted()
    const now = latest.current
    const level = now === null || musicLevel(now) > 0 ? [] : musicWrites(client.view(), usualLevel)
    const own = { media: placed.sha256, at: 0, gain: 1, name, ...(seconds === null ? {} : { from }) }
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
