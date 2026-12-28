import type { DeckId } from "@airdesign/catalog"

import { filmBytes, keepFilmFile, uploadFilmFile } from "../doom/film-media.js"
import type { AgentPhoto, Recorded } from "./photo-asks.js"
import type { PhotoBench, PhotoRefused, PhotoVisit } from "./photo-bench.js"

type Asked = Parameters<AgentPhoto["recording"]>[1] & { readonly deck: DeckId }

const asH264 =
  "Make it an MP4 with H.264 first, such as with ffmpeg -i in.mov -c:v libx264 -pix_fmt yuv420p out.mp4, and send that file."
const refusals = {
  owner: "This film belongs to another account, or you can only view it.",
  deck: "Only a film takes recordings. Create a film, or open one, and send the recording there.",
  storage: "This server keeps no recordings.",
  waiting: "Too many files are on their way to this account. Send those first, or wait an hour.",
  limit: "The film or this account is at its storage limit.",
  present: "This file is a picture that the film already holds, not a recording.",
  type: `This file is not a recording in an MP4 or MOV file, or it does not have the SHA-256 you gave. ${asH264}`,
  codec: `This recording is not in H.264, so films can't play it in every browser. ${asH264} Newer Macs and iPhones often record in HEVC.`,
  size: "This recording is larger than 200 MB. Send a shorter part, or make it smaller.",
  length: "This recording is longer than a minute. Cut it to the part that matters, up to 60 seconds, and send that.",
  pixels: "This recording has more pixels than 3840 by 2160. Make it smaller and send that.",
  missing: "The recording did not arrive. Make this same call again and send the file once more.",
} as const

const isKnown = (refusal: string): refusal is keyof typeof refusals => Object.hasOwn(refusals, refusal)

const refused = (refusal: string): Recorded => ({
  ok: false,
  refusal,
  note: isKnown(refusal) ? refusals[refusal] : "The recording could not be kept. Try again.",
})

export async function recordedIn(
  bench: PhotoBench,
  visit: PhotoVisit,
  { deck, sha256, bytes, at }: Asked,
  left: () => number,
): Promise<Recorded | PhotoRefused> {
  const { db, email, store, stores } = visit
  const file = { deck, sha256 }
  const kept = await keepFilmFile(db, file, email, store, stores)
  if (!kept.ok && kept.refusal !== "missing") return refused(kept.refusal)
  if (!kept.ok) {
    const link = await uploadFilmFile(db, { ...file, bytes }, email, store, stores)
    if (!link.ok) return refused(link.refusal)
    return "url" in link ? { ok: true, send: { url: link.url, headers: link.headers } } : refused("missing")
  }
  if (kept.file.kind !== "video") return refused("type")
  const film = store === undefined ? undefined : await filmBytes(db, file, store)
  return film === undefined ? refused("missing") : bench.recorded(visit, { ...file, film, at }, left())
}
