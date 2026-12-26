import { join } from "../../packages/film/src/keep/join.ts"
import type { Piece, Quality } from "../../packages/film/src/keep/pieces.ts"
import { pressOf } from "../../packages/film/src/keep/press.ts"
import { headOf, keep } from "../../packages/film/src/keep/store.ts"
import { sampleShot } from "../../packages/film/src/testing/sample-film.ts"

const fps = 24
const size = { width: 256, height: 144 }
const now: Quality = { ...size, passes: 4, codec: "avc1.640033", bitsPerPixel: 0.35 }
const before: Quality = { ...now, width: 192, height: 108 }

async function pressed(key: string, colour: string, quality: Quality) {
  const press = pressOf(quality, fps)
  const { width, height } = quality
  const picture = new OffscreenCanvas(width, height)
  const pen = picture.getContext("2d")!
  for (let index = 0; index < fps * 2; index++) {
    pen.fillStyle = colour
    pen.fillRect(0, 0, width, height)
    pen.fillStyle = "white"
    pen.fillRect((index * width) / 64, 0, width / 8, height / 2)
    const [timestamp, duration] = [Math.round((index * 1e6) / fps), Math.round(1e6 / fps)]
    press.add({ frame: new VideoFrame(picture, { timestamp, duration }), glance: new Uint8Array(0) }, index)
  }
  await keep(key, await press.finish(), new Set())
}

async function seenIn(film: Blob, seconds: readonly number[]) {
  const video = document.createElement("video")
  video.muted = true
  video.src = URL.createObjectURL(film)
  await new Promise((resolve, reject) => {
    video.onloadeddata = resolve
    video.onerror = reject
  })
  const seen = []
  for (const at of seconds) {
    const sought = new Promise<void>((resolve, reject) => {
      video.onerror = () => {
        reject(new Error(video.error?.message))
      }
      const look = () =>
        video.requestVideoFrameCallback((_now, { mediaTime }) => {
          if (Math.abs(at - mediaTime) < 1 / fps) resolve()
          else look()
        })
      look()
    })
    video.currentTime = at
    await sought
    const read = new OffscreenCanvas(size.width, size.height).getContext("2d")!
    read.drawImage(video, 0, 0)
    const { data } = read.getImageData(0, 20, size.width, 1)
    const bar = Array.from({ length: size.width }, (_, x) => x).filter(
      (x) => Math.min(...data.slice(x * 4, x * 4 + 3)) > 215,
    )
    seen.push({ colour: [...read.getImageData(20, 130, 1, 1).data.slice(0, 3)], bar: bar[0] ?? -1 })
  }
  return { seen, long: video.duration }
}

type Look = { readonly colour: string; readonly old: boolean }
const frames = fps * 2
const tail = 8

async function piecesFor(looks: readonly Look[]) {
  const shot = sampleShot({})
  const pieces: Piece[] = looks.map((_, index) => {
    return { key: `piece-${index}`, shot, from: 0, drawn: frames, at: index * (frames - tail), frames: frames - tail }
  })
  for (const [index, { colour, old }] of looks.entries()) await pressed(pieces[index]!.key, colour, old ? before : now)
  return pieces
}

async function joined(looks: readonly Look[]) {
  const pieces = await piecesFor(looks)
  const heads = await Promise.all(pieces.map(async ({ key }) => headOf(key)))
  const film = await join(pieces, fps, now, null)
  const { seen, long } = await seenIn(
    film,
    pieces.flatMap(({ at }) => [(at + 7.5) / fps, (at + 38.5) / fps]),
  )
  return { kinds: new Set(heads.map((head) => head?.description?.join())).size, seen, long }
}

async function stopped(looks: readonly Look[]) {
  const pieces = await piecesFor(looks)
  const stop = new AbortController()
  let decoders = 0
  window.VideoDecoder = class extends VideoDecoder {
    constructor(init: VideoDecoderInit) {
      super(init)
      if (++decoders === pieces.length) stop.abort("stopped")
    }
  }
  return join(pieces, fps, now, null, stop.signal).then(
    () => "a film",
    (reason: unknown) => String(reason),
  )
}

export const joinTries = { joined, stopped }
Object.assign(window, { filmTries: joinTries })
