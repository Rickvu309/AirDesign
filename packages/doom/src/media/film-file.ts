import { fourcc } from "./raster-size.js"
import { type ReadPart, readMp4 } from "./mp4-tracks.js"
import { mp3Seconds, oggSeconds, wavSeconds } from "./sound-length.js"

export const filmFileLimits = {
  sound: 25_000_000,
  video: 200_000_000,
  soundSeconds: 600,
  videoSeconds: 60,
  pixels: 3840 * 2160,
} as const

export type FilmFile =
  | {
      readonly kind: "sound"
      readonly type: "audio/mpeg" | "audio/wav" | "audio/ogg" | "audio/mp4"
      readonly seconds: number
    }
  | {
      readonly kind: "video"
      readonly type: "video/mp4" | "video/quicktime"
      readonly seconds: number
      readonly width: number
      readonly height: number
      readonly sound: boolean
    }

export const filmFaults = ["type", "codec", "size", "length", "pixels"] as const
export type FilmFault = (typeof filmFaults)[number]

const rounded = (seconds: number) => Math.round(seconds * 1000) / 1000

async function soundOf(size: number, read: ReadPart, head: Uint8Array): Promise<FilmFile | FilmFault> {
  const tag = fourcc(head, 0)
  const type =
    tag === "RIFF" && fourcc(head, 8) === "WAVE"
      ? "audio/wav"
      : tag === "OggS"
        ? "audio/ogg"
        : tag.startsWith("ID3") || (head[0] === 0xff && ((head[1] ?? 0) & 0xe0) === 0xe0)
          ? "audio/mpeg"
          : null
  if (type === null) return "type"
  if (size > filmFileLimits.sound) return "size"
  const bytes = await read(0, size)
  const seconds = { "audio/wav": wavSeconds, "audio/ogg": oggSeconds, "audio/mpeg": mp3Seconds }[type](bytes)
  return typeof seconds === "string" ? seconds : { kind: "sound", type, seconds: rounded(seconds) }
}

async function movieOf(size: number, read: ReadPart, head: Uint8Array): Promise<FilmFile | FilmFault> {
  const movie = await readMp4(size, read)
  if (typeof movie === "string") return movie
  const seconds = rounded(movie.seconds)
  if (movie.picture === undefined)
    return size > filmFileLimits.sound ? "size" : { kind: "sound", type: "audio/mp4", seconds }
  const { width, height } = movie.picture
  if (width * height > filmFileLimits.pixels) return "pixels"
  const type = fourcc(head, 8) === "qt  " ? "video/quicktime" : "video/mp4"
  return { kind: "video", type, seconds, width, height, sound: movie.sound }
}

export async function readFilmFile(size: number, read: ReadPart): Promise<FilmFile | FilmFault> {
  if (size > filmFileLimits.video) return "size"
  if (size < 16) return "type"
  const head = await read(0, 16)
  const found = await (fourcc(head, 4) === "ftyp" ? movieOf : soundOf)(size, read, head)
  if (typeof found === "string") return found
  if (!(found.seconds > 0)) return "type"
  const most = found.kind === "sound" ? filmFileLimits.soundSeconds : filmFileLimits.videoSeconds
  return found.seconds >= most + 1 ? "length" : found
}
