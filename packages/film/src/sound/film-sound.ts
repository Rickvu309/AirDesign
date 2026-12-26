import type { Film, FilmShot } from "../film.js"
import { heardOf } from "./heard.js"
import { type Index, type Kit, kitFrom } from "./kit.js"
import { rate } from "./level.js"
import { mixOf, performed, type Stems } from "./mix.js"
import { restOf } from "./rest.js"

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

export function filmSound(): (film: Film<FilmShot>, signal?: AbortSignal) => Promise<AudioBuffer> {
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
    const key = JSON.stringify(heardOf(film))
    const stems = last?.key === key ? last.stems : await performed(instruments, film, rest)
    last = { key, stems }
    const [left, right] = await mixOf(stems, film, rest)
    const buffer = new AudioBuffer({ length: left.length, numberOfChannels: 2, sampleRate: rate })
    buffer.copyToChannel(left, 0)
    buffer.copyToChannel(right, 1)
    return buffer
  }
}
