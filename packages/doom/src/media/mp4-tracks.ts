import { fourcc } from "./raster-size.js"

export type ReadPart = (at: number, bytes: number) => Promise<Uint8Array>

type Movie = {
  readonly seconds: number
  readonly picture?: { readonly width: number; readonly height: number }
  readonly sound: boolean
}
type Box = { readonly kind: string; readonly from: number; readonly end: number }

const mostBoxes = 100
const largestIndex = 16_000_000
const boxHead = 16

const viewOf = (bytes: Uint8Array) => new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)

function boxAt(head: Uint8Array, within: number, at: number, end: number): Box | undefined {
  if (within + 8 > head.length) return undefined
  const view = viewOf(head)
  const short = view.getUint32(within)
  const long = short === 1
  if (long && within + 16 > head.length) return undefined
  const size = long ? Number(view.getBigUint64(within + 8)) : short === 0 ? end - at : short
  const from = at + (long ? 16 : 8)
  return at + size < from || at + size > end ? undefined : { kind: fourcc(head, within + 4), from, end: at + size }
}

function boxesIn(bytes: Uint8Array, from: number, end: number): readonly Box[] | undefined {
  const boxes: Box[] = []
  for (let at = from; at + 8 <= end;) {
    const box = boxAt(bytes, at, at, end)
    if (box === undefined || boxes.length >= mostBoxes) return undefined
    boxes.push(box)
    at = box.end
  }
  return boxes
}

function inside(bytes: Uint8Array, box: Box, ...path: readonly string[]): Box | undefined {
  return path.reduce<Box | undefined>(
    (at, kind) => (at === undefined ? undefined : boxesIn(bytes, at.from, at.end)?.find((each) => each.kind === kind)),
    box,
  )
}

async function indexOf(size: number, read: ReadPart): Promise<Uint8Array | "type"> {
  let index: Box | undefined
  let media = false
  for (let at = 0, seen = 0; at + 8 <= size; seen += 1) {
    if (seen >= mostBoxes) return "type"
    const head = await read(at, Math.min(boxHead, size - at))
    const box = boxAt(head, 0, at, size)
    if (box === undefined) return "type"
    if (box.kind === "moov") index ??= box
    media ||= box.kind === "mdat"
    at = box.end
  }
  if (index === undefined || !media || index.end - index.from > largestIndex) return "type"
  return read(index.from, index.end - index.from)
}

const stills: ReadonlySet<string> = new Set(["jpeg", "png ", "mjpa", "mjpb"])
const shownCodecs: ReadonlySet<string> = new Set(["avc1", "avc3"])
const quarter = 0x10000

function trackOf(bytes: Uint8Array, track: Box) {
  const view = viewOf(bytes)
  const handler = inside(bytes, track, "mdia", "hdlr")
  const timing = inside(bytes, track, "mdia", "mdhd")
  const table = inside(bytes, track, "mdia", "minf", "stbl")
  const entries = table === undefined ? undefined : inside(bytes, table, "stsd")
  const times = table === undefined ? undefined : inside(bytes, table, "stts")
  if (handler === undefined || handler.end - handler.from < 12) return undefined
  const role = fourcc(bytes, handler.from + 8)
  if (role !== "vide" && role !== "soun") return { role: "other" as const }
  if (timing === undefined || entries === undefined || times === undefined) return undefined
  if (timing.end - timing.from < 24 || entries.end - entries.from < 16 || times.end - times.from < 8) return undefined
  const scale = view.getUint32(timing.from + (bytes[timing.from] === 1 ? 20 : 12))
  const runs = view.getUint32(times.from + 4)
  if (scale === 0 || times.from + 8 + runs * 8 > times.end) return undefined
  let lasts = 0
  for (let run = 0; run < runs; run += 1) {
    const at = times.from + 8 + run * 8
    lasts += view.getUint32(at) * view.getUint32(at + 4)
  }
  const codec = fourcc(bytes, entries.from + 12)
  if (role === "soun") return { role: "soun" as const, codec, seconds: lasts / scale }
  if (entries.end - entries.from < 44) return undefined
  const size = { width: view.getUint16(entries.from + 40), height: view.getUint16(entries.from + 42) }
  const head = inside(bytes, track, "tkhd")
  const matrix = head === undefined ? 0 : head.from + (bytes[head.from] === 1 ? 52 : 40)
  const turned = head !== undefined && matrix + 8 <= head.end && Math.abs(view.getInt32(matrix + 4)) === quarter
  return {
    role: "vide" as const,
    codec,
    seconds: lasts / scale,
    size: turned ? { width: size.height, height: size.width } : size,
  }
}

export async function readMp4(size: number, read: ReadPart): Promise<Movie | "type" | "codec"> {
  const bytes = await indexOf(size, read)
  if (bytes === "type") return bytes
  const boxes = boxesIn(bytes, 0, bytes.length)
  if (boxes === undefined || boxes.some((box) => box.kind === "mvex")) return "type"
  const tracks = boxes.filter((box) => box.kind === "trak").map((box) => trackOf(bytes, box))
  if (tracks.includes(undefined)) return "type"
  const sound = tracks.find((track) => track?.role === "soun")
  const pictures = tracks.flatMap((track) => (track?.role === "vide" && !stills.has(track.codec) ? [track] : []))
  const [picture] = pictures
  if (picture === undefined) {
    if (sound?.role !== "soun") return "type"
    return sound.codec === "mp4a" ? { seconds: sound.seconds, sound: true } : "codec"
  }
  if (!shownCodecs.has(picture.codec)) return "codec"
  if (picture.size.width === 0 || picture.size.height === 0) return "type"
  return { seconds: picture.seconds, picture: picture.size, sound: sound?.role === "soun" && sound.codec === "mp4a" }
}
