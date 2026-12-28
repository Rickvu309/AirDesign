import type { Film, FilmShot } from "../film.js"
import { type Heard, heardOf } from "./heard.js"
import { type Index, type Kit, kitFrom } from "./kit.js"
import { rate } from "./level.js"
import { mixOf, performed, type Stems } from "./mix.js"
import { type Rest, restOf } from "./rest.js"
import { type Cut, cutOf, startIn } from "./song.js"

const sheets: Readonly<Record<string, URL>> = {
  "tones.mp3": new URL("../../sounds/tones.mp3", import.meta.url),
  "band.mp3": new URL("../../sounds/band.mp3", import.meta.url),
  "drums.mp3": new URL("../../sounds/drums.mp3", import.meta.url),
  "foley.mp3": new URL("../../sounds/foley.mp3", import.meta.url),
  "touch.mp3": new URL("../../sounds/touch.mp3", import.meta.url),
}
const index = new URL("../../sounds/kit.json", import.meta.url)

async function loaded(url: URL): Promise<Response> {
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`a sound did not load: ${String(answer.status)}`)
  return answer
}

async function loadKit(): Promise<Kit> {
  const takes = (await (await loaded(index)).json()) as Index
  const decoder = new OfflineAudioContext(1, 1, rate)
  const heard = await Promise.all(
    takes.files.map(async (file) => {
      const bytes = await (await loaded(sheets[file]!)).arrayBuffer()
      return (await decoder.decodeAudioData(bytes)).getChannelData(0)
    }),
  )
  return kitFrom(takes, heard)
}

async function songOf(bytes: ArrayBuffer) {
  const heard = await new OfflineAudioContext(2, 1, rate).decodeAudioData(bytes)
  const left = heard.getChannelData(0)
  return [left, heard.numberOfChannels > 1 ? heard.getChannelData(1) : left] as const
}

export async function songStart(file: Blob, seconds: number, signal: AbortSignal): Promise<number | null> {
  const song = await songOf(await file.arrayBuffer()).catch(() => null)
  return song === null ? null : startIn(song, seconds, restOf(signal))
}

type Media = (asset: string) => Promise<Blob>

function songsFrom(media: Media): (heard: Heard, rest: Rest) => Promise<Cut | undefined> {
  let last: { readonly key: string; readonly cut: Cut } | null = null
  return async ({ song, seconds }, rest) => {
    if (song === undefined) return undefined
    const key = JSON.stringify([song, seconds])
    if (last?.key === key) return last.cut
    const bytes = await (await media(song.media)).arrayBuffer()
    await rest()
    const pair = await songOf(bytes)
    await rest()
    const cut = await cutOf(pair, song, seconds, rest)
    last = { key, cut }
    return cut
  }
}

export function filmSound(media: Media): (film: Film<FilmShot>, signal?: AbortSignal) => Promise<AudioBuffer> {
  const cutFor = songsFrom(media)
  let kit: Promise<Kit> | null = null
  let last: { readonly key: string; readonly stems: Stems } | null = null
  return async (film, signal) => {
    const rest = restOf(signal)
    kit ??= loadKit().catch((error: unknown) => {
      kit = null
      throw error
    })
    const instruments = await kit
    await rest()
    const heard = heardOf(film)
    const key = JSON.stringify(heard)
    const stems = last?.key === key ? last.stems : await performed(instruments, film, rest, await cutFor(heard, rest))
    last = { key, stems }
    const [left, right] = await mixOf(stems, film, rest)
    const buffer = new AudioBuffer({ length: left.length, numberOfChannels: 2, sampleRate: rate })
    buffer.copyToChannel(left, 0)
    buffer.copyToChannel(right, 1)
    return buffer
  }
}
