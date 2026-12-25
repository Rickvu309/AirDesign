const letters = (word: string) => Uint8Array.from(word, (letter) => letter.charCodeAt(0))

export function joined(...parts: readonly Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let at = 0
  for (const part of parts) {
    all.set(part, at)
    at += part.length
  }
  return all
}

function numbers(little: boolean, ...fields: readonly (readonly [bytes: 1 | 2 | 4, value: number])[]): Uint8Array {
  const all = new Uint8Array(fields.reduce((sum, [bytes]) => sum + bytes, 0))
  const view = new DataView(all.buffer)
  let at = 0
  for (const [bytes, value] of fields) {
    if (bytes === 1) view.setUint8(at, value)
    else if (bytes === 2) view.setUint16(at, value, little)
    else view.setUint32(at, value, little)
    at += bytes
  }
  return all
}

const four = (...values: readonly number[]) => numbers(false, ...values.map((value) => [4, value] as const))

export function wavFile({ seconds = 2, code = 1, rate = 8_000 } = {}): Uint8Array {
  const data = seconds * rate
  return joined(
    letters("RIFF"),
    numbers(true, [4, 36 + data]),
    letters("WAVEfmt "),
    numbers(true, [4, 16], [2, code], [2, 1], [4, rate], [4, rate], [2, 1], [2, 8]),
    letters("data"),
    numbers(true, [4, data]),
    new Uint8Array(data).fill(128),
  )
}

export function mp3File(frames: number): Uint8Array {
  const frame = new Uint8Array(417)
  frame.set([0xff, 0xfb, 0x90, 0x00])
  return joined(letters("ID3"), new Uint8Array([3, 0, 0, 0, 0, 0, 0]), ...Array.from({ length: frames }, () => frame))
}

function oggPage(reached: number, body: Uint8Array): Uint8Array {
  return joined(
    letters("OggS"),
    numbers(true, [2, 0], [4, reached], [4, 0], [4, 7], [4, 0], [4, 0], [1, 1], [1, body.length]),
    body,
  )
}

export const oggFile = (seconds: number): Uint8Array =>
  joined(
    oggPage(0, joined(letters("OpusHead"), numbers(true, [1, 1], [1, 2], [2, 312], [4, 48_000], [2, 0], [1, 0]))),
    oggPage(seconds * 48_000 + 312, new Uint8Array(20)),
  )

function box(kind: string, ...parts: readonly Uint8Array[]): Uint8Array {
  const body = joined(...parts)
  return joined(four(body.length + 8), letters(kind), body)
}

export type FilmTrack = {
  readonly role: "vide" | "soun"
  readonly codec: string
  readonly seconds: number
  readonly width?: number
  readonly height?: number
  readonly turned?: boolean
}

function track({ role, codec, seconds, width = 640, height = 360, turned = false }: FilmTrack): Uint8Array {
  const turn = turned ? [0, 0x10000, 0, 0xffff0000, 0] : [0x10000, 0, 0, 0, 0x10000]
  const entry = joined(
    four(0, 0),
    numbers(false, [4, 0], [4, 0], [4, 0], [4, 0], [2, width], [2, height]),
    new Uint8Array(50),
  )
  return box(
    "trak",
    box("tkhd", new Uint8Array(40), four(...turn, 0, 0, 0, 0x40000000), new Uint8Array(8)),
    box(
      "mdia",
      box("mdhd", four(0, 0, 0, 1_000, seconds * 1_000, 0)),
      box("hdlr", four(0, 0), letters(role), new Uint8Array(12)),
      box("minf", box("stbl", box("stsd", four(0, 1), box(codec, entry)), box("stts", four(0, 1, seconds * 10, 100)))),
    ),
  )
}

export function movieFile(
  tracks: readonly FilmTrack[],
  { brand = "isom", pieces = false, media = 64, empty = 0 } = {},
): Uint8Array {
  return joined(
    box("ftyp", letters(brand), four(0)),
    box("mdat", new Uint8Array(media)),
    box(
      "moov",
      ...tracks.map(track),
      ...Array.from({ length: empty }, () => box("free")),
      ...(pieces ? [box("mvex", four(0))] : []),
    ),
  )
}
