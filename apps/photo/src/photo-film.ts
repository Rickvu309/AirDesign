import { createWriteStream } from "node:fs"
import { mkdtemp, rm } from "node:fs/promises"
import type { IncomingMessage } from "node:http"
import path from "node:path"
import { Transform } from "node:stream"
import { pipeline } from "node:stream/promises"

import type { FilmAsk, PhotoAsk, PhotoDone } from "./photo-wire.ts"
import type { Screen } from "./record/record.ts"

export type Work = (ask: PhotoAsk | FilmAsk, signal: AbortSignal) => Promise<PhotoDone>
export type Asked = { readonly op: "recording" } | Omit<Extract<FilmAsk, { readonly op: "shots" }>, "file">

export class TooLarge extends Error {}

function upTo(most: number): Transform {
  let size = 0
  return new Transform({
    transform(piece: Buffer, _, next) {
      size += piece.length
      if (size > most) next(new TooLarge())
      else next(null, piece)
    },
  })
}

const based = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64")

async function told(screen: Screen, work: Work, signal: AbortSignal) {
  const { picture, ...rest } = screen
  if (picture === null) return { ...rest, picture: null, words: [] }
  const read = await work({ op: "words", image: picture }, signal)
  return { ...rest, picture: based(picture), words: "words" in read ? read.words : null }
}

export async function filmAnswer(
  req: IncomingMessage,
  asked: Asked,
  {
    work,
    signal,
    most,
    folder: parent,
  }: { readonly work: Work; readonly signal: AbortSignal; readonly most: number; readonly folder: string },
): Promise<PhotoDone | { readonly film: object }> {
  if (Number(req.headers["content-length"] ?? 0) > most) throw new TooLarge()
  const folder = await mkdtemp(path.join(parent, "film-"))
  try {
    const file = path.join(folder, "film.mov")
    await pipeline(req.iterator({ destroyOnReturn: false }), upTo(most), createWriteStream(file))
    const done = await work({ ...asked, file }, signal)
    if ("shots" in done) return { film: { ...done, shots: done.shots.map(based) } }
    if (!("recording" in done)) return done
    const { screens, ...recording } = done.recording
    const read: object[] = []
    for (const screen of screens) read.push(await told(screen, work, signal))
    return { film: { ...recording, screens: read } }
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}
