import { fourcc } from "./raster-size.js"

type Length = number | "type" | "codec"

const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

const mostChunks = 1_000
const waveCodes = { plain: 1, float: 3, extended: 0xfffe } as const
const samplesPerSecond = { least: 8_000, most: 192_000 } as const

export function wavSeconds(bytes: Uint8Array): Length {
  const view = viewOf(bytes)
  let perSecond: number | undefined
  for (let at = 12, seen = 0; at + 8 <= bytes.length && seen < mostChunks; seen += 1) {
    const kind = fourcc(bytes, at)
    const size = view.getUint32(at + 4, true)
    const from = at + 8
    if (kind === "fmt ") {
      if (size < 16 || from + size > bytes.length) return "type"
      const code = view.getUint16(from, true)
      const inner = code === waveCodes.extended && size >= 26 ? view.getUint16(from + 24, true) : code
      if (inner !== waveCodes.plain && inner !== waveCodes.float) return "codec"
      const channels = view.getUint16(from + 2, true)
      const rate = view.getUint32(from + 4, true)
      const frame = view.getUint16(from + 12, true)
      if (channels < 1 || channels > 8 || frame !== (channels * view.getUint16(from + 14, true)) / 8) return "type"
      if (frame === 0 || rate < samplesPerSecond.least || rate > samplesPerSecond.most) return "type"
      perSecond = rate * frame
    }
    if (kind === "data") return perSecond === undefined ? "type" : Math.min(size, bytes.length - from) / perSecond
    at = from + size + (size % 2)
  }
  return "type"
}

const pageHead = 27
const startOf = { opus: "OpusHead", vorbis: "\u0001vorbis\0" } as const

export function oggSeconds(bytes: Uint8Array): Length {
  const view = viewOf(bytes)
  let rate: number | undefined
  let skipped = 0
  let last = 0
  let stream: number | undefined
  for (let at = 0; at + pageHead <= bytes.length && fourcc(bytes, at) === "OggS";) {
    const segments = bytes[at + 26] ?? 0
    const from = at + pageHead + segments
    if (from > bytes.length) return "type"
    const end = bytes.subarray(at + pageHead, from).reduce((sum, each) => sum + each, from)
    if (end > bytes.length) return "type"
    const own = view.getUint32(at + 14, true)
    if (rate === undefined) {
      stream = own
      if (end - from >= 19 && fourcc(bytes, from) + fourcc(bytes, from + 4) === startOf.opus) {
        rate = 48_000
        skipped = view.getUint16(from + 10, true)
      } else if (end - from >= 30 && fourcc(bytes, from) + fourcc(bytes, from + 4) === startOf.vorbis)
        rate = view.getUint32(from + 12, true)
      else return "codec"
      if (rate < samplesPerSecond.least || rate > samplesPerSecond.most) return "type"
    } else if (own !== stream) return "codec"
    const reached = Number(view.getBigInt64(at + 6, true))
    if (reached > last) last = reached
    at = end
  }
  return rate === undefined ? "type" : (last - skipped) / rate
}

const layerThree = 1
const mpeg = { one: 3, two: 2, twoAndHalf: 0 } as const
const kilobits = {
  one: [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
  two: [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
} as const
const rates = [44_100, 48_000, 32_000] as const

function mp3Frame(bytes: Uint8Array, at: number): { readonly bytes: number; readonly seconds: number } | undefined {
  const [sync = 0, kind = 0, pace = 0] = [bytes[at], bytes[at + 1], bytes[at + 2]]
  if (sync !== 0xff || (kind & 0xe0) !== 0xe0 || ((kind >> 1) & 3) !== layerThree) return undefined
  const version = (kind >> 3) & 3
  const first = version === mpeg.one
  const bits = (first ? kilobits.one : kilobits.two)[(pace >> 4) - 1]
  const full = rates[((pace >> 2) & 3) as 0 | 1 | 2]
  if (bits === undefined || full === undefined || version === 1) return undefined
  const rate = first ? full : version === mpeg.two ? full / 2 : full / 4
  const samples = first ? 1152 : 576
  return { bytes: Math.floor((samples * bits * 125) / rate) + ((pace >> 1) & 1), seconds: samples / rate }
}

function pastTag(bytes: Uint8Array): number {
  if (!fourcc(bytes, 0).startsWith("ID3")) return 0
  const size = [6, 7, 8, 9].reduce((sum, at) => sum * 128 + ((bytes[at] ?? 0) & 0x7f), 0)
  return 10 + size + ((bytes[5] ?? 0) & 0x10 ? 10 : 0)
}

const framesInRow = 3
const lostPart = 0.1

export function mp3Seconds(bytes: Uint8Array): Length {
  const start = pastTag(bytes)
  const most = (bytes.length - start) * lostPart
  let lost = 0
  let seconds = 0
  let row = 0
  let longest = 0
  for (let at = start; at + 4 <= bytes.length;) {
    const frame = mp3Frame(bytes, at)
    if (frame === undefined) {
      row = 0
      at += 1
      lost += 1
      if (lost > most) return "type"
      continue
    }
    seconds += frame.seconds
    row += 1
    longest = Math.max(longest, row)
    at += frame.bytes
  }
  return longest < framesInRow ? "type" : seconds
}
