import type { DeckId } from "@airdesign/catalog"
import { filmFileLimits } from "@airdesign/doom"
import type { DeckHost } from "@airdesign/agent"

import type { OriginalStore } from "../platform/original-store.js"
import type { Sql } from "../platform/pool.js"
import { keepFilmFile, uploadFilmFile } from "./film-media.js"

type Kept = Awaited<ReturnType<NonNullable<DeckHost["songs"]>>>
type Visit = {
  readonly db: Sql
  readonly email: string
  readonly store: OriginalStore | undefined
  readonly stores: number
}

const refusals = {
  owner: "This film belongs to another account, or you can only view it.",
  deck: "Only a film takes a song. Create a film, or open one, and send the song there.",
  storage: "This server keeps no songs.",
  waiting: "Too many files are on their way to this account. Send those first, or wait an hour.",
  limit: "The film or this account is at its storage limit.",
  present: "This file is a picture that the film already holds, not a song.",
  type: "This file is not an MP3, M4A or WAV, or it does not have the SHA-256 you gave.",
  codec: "Films can't play this file in every browser. Make it an MP3 first and send that.",
  size: "This song is larger than 25 MB. Make it an MP3 and send that.",
  length: "A song is an MP3, M4A or WAV of up to 10 minutes. Cut it to the part that matters and send that.",
  pixels: "This file is a video, not a song.",
  missing: "The song did not arrive. Make this same call again and send the file once more.",
} as const

const isKnown = (refusal: string): refusal is keyof typeof refusals => Object.hasOwn(refusals, refusal)
const refused = (refusal: string): Kept => ({
  ok: false,
  refusal,
  note: isKnown(refusal) ? refusals[refusal] : "The song could not be kept. Try again.",
})

export async function songKept(
  { db, email, store, stores }: Visit,
  deck: DeckId,
  { sha256, bytes }: Parameters<NonNullable<DeckHost["songs"]>>[1],
): Promise<Kept> {
  const file = { deck, sha256 }
  const kept = await keepFilmFile(db, file, email, store, stores)
  if (kept.ok) {
    const { file: found } = kept
    return found.kind === "sound" && found.type !== "audio/ogg" ? { ok: true, seconds: found.seconds } : refused("type")
  }
  if (kept.refusal !== "missing") return refused(kept.refusal)
  if (bytes > filmFileLimits.sound) return refused("size")
  const link = await uploadFilmFile(db, { ...file, bytes }, email, store, stores)
  if (!link.ok) return refused(link.refusal)
  return "url" in link ? { ok: true, send: { url: link.url, headers: link.headers } } : refused("missing")
}
