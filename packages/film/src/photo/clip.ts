import { BlobSource, EncodedPacketSink, Input, MP4, QTFF, VideoSampleSink } from "mediabunny"
import type { Material } from "../film.js"
import type { Draw, Screen } from "./picture.js"
import { readingOf } from "./reading.js"

const barely = 1e-3
const pictures = new Set(["avif", "avis", "heic", "heix", "hevc", "heim", "heis", "mif1", "msf1"])
const boxes = new Set(["ftyp", "moov", "mdat", "wide", "free", "skip"])

export async function moves(file: Blob): Promise<boolean> {
  const letters = new TextDecoder("latin1").decode(await file.slice(4, 12).arrayBuffer())
  return boxes.has(letters.slice(0, 4)) && !(letters.startsWith("ftyp") && pictures.has(letters.slice(4)))
}

export function frameAt(times: readonly number[], seconds: number, { from, to } = { from: 0, to: Infinity }): number {
  const last = Math.max(0, Math.min(to, times.length - 1))
  const first = Math.min(from, last)
  const wanted = times[first]! + Math.max(0, seconds) + barely
  let [low, top] = [first, last]
  while (low < top) {
    const middle = Math.ceil((low + top) / 2)
    if (times[middle]! <= wanted) low = middle
    else top = middle - 1
  }
  return low
}

export function playedOf(stamps: readonly number[]): number[] {
  const inOrder = [...stamps].sort((one, other) => one - other)
  const kept = inOrder.filter((at) => at > -barely)
  return kept.length > 0 ? kept : inOrder
}

export type Clip = {
  readonly lasts: number
  readonly size: { readonly width: number; readonly height: number }
  readonly frameAt: (seconds: number) => number
  readonly show: (frame: number, paint: (draw: Draw) => void) => Promise<void>
  readonly still: () => Promise<ImageBitmap>
  readonly play: (screen: Screen, seconds: number) => Promise<void>
  readonly rest: () => void
  readonly close: () => void
}

export async function clipOf(file: Blob, frames?: Material["frames"], readers?: number): Promise<Clip> {
  const input = new Input({ source: new BlobSource(file), formats: [MP4, QTFF] })
  const track = await input.getPrimaryVideoTrack()
  if (track === null || !(await track.canDecode())) {
    input.dispose()
    throw new Error("this browser cannot read this video")
  }
  const all: number[] = []
  let end = 0
  const packets = new EncodedPacketSink(track).packets(undefined, undefined, { metadataOnly: true })
  for await (const { timestamp, duration } of packets) {
    all.push(timestamp)
    end = Math.max(end, timestamp + duration)
  }
  const times = playedOf(all)
  const sink = new VideoSampleSink(track)
  const { read, rest: drop } = readingOf(
    (frame) => sink.samples(times[frame]!),
    ({ timestamp }) => frameAt(times, timestamp - times[0]!),
    readers,
  )
  let shown = -1
  let inTurn: Promise<unknown> = Promise.resolve()

  async function alone<Result>(work: () => Promise<Result>): Promise<Result> {
    const result = inTurn.then(work)
    inTurn = result.catch(() => undefined)
    return result
  }

  const show = async (frame: number, paint: (draw: Draw) => void) => {
    const sample = await read(frame)
    paint((pen, x, y, width, height) => {
      sample.draw(pen, x, y, width, height)
    })
  }

  const rest = async () =>
    alone(async () => {
      drop()
    })

  return {
    lasts: end - times[0]!,
    size: { width: track.displayWidth, height: track.displayHeight },
    frameAt: (seconds) => frameAt(times, seconds, frames),
    show: async (frame, paint) => alone(async () => show(frame, paint)),
    rest: () => void rest(),
    still: async () =>
      alone(async () => {
        const sample = await read(frameAt(times, 0, frames))
        const canvas = new OffscreenCanvas(sample.displayWidth, sample.displayHeight)
        sample.draw(canvas.getContext("2d")!, 0, 0)
        return canvas.transferToImageBitmap()
      }),
    play: async ({ texture, paint }, seconds) =>
      alone(async () => {
        const frame = frameAt(times, seconds, frames)
        if (frame === shown) return
        await show(frame, paint)
        texture.needsUpdate = true
        shown = frame
      }),
    close() {
      void rest().then(() => {
        input.dispose()
      })
    },
  }
}
