import { spawn } from "node:child_process"

import type { Reel } from "./reel.ts"

export type Film = {
  readonly file: string
  readonly seconds: number
  readonly width: number
  readonly height: number
  readonly matrix: string
  readonly shown: readonly number[]
}
export type Shot = { readonly rgb: Uint8Array; readonly width: number; readonly height: number }

export class NotAFilm extends Error {}

const rate = 12
const area = 256_000
const longest = 62
const mostPixels = 3840 * 2160
const roundingSeconds = 0.002
const high = 720
const said = 2_000

const allowed = "h264,aac,alac,mp3,opus,pcm_s16le,pcm_s16be,pcm_s24le,pcm_s24be,pcm_f32le"
const mostAsked = 150_000_000
const mostListed = 8_000_000
const mostFrames = 16_000
const mostMs = 100_000

const opened = [
  ...["-max_alloc", String(mostAsked), "-protocol_whitelist", "file", "-codec_whitelist", allowed],
  ...["-f", "mov"],
]
const drawn = [...opened, "-max_pixels", String(mostPixels), "-c:v", "h264"]

function run(command: "ffmpeg" | "ffprobe", args: readonly string[], take: (piece: Buffer) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const tool = spawn(command, ["-v", "error", ...args], { stdio: ["ignore", "pipe", "pipe"], env: {} })
    let words = ""
    const late = setTimeout(() => {
      tool.kill("SIGKILL")
      reject(new NotAFilm("takes too long"))
    }, mostMs)
    tool.stdout.on("data", (piece: Buffer) => {
      try {
        take(piece)
      } catch (error) {
        tool.kill("SIGKILL")
        tool.stdout.destroy()
        reject(error instanceof Error ? error : new NotAFilm("cannot be read"))
      }
    })
    tool.stderr.on("data", (piece: Buffer) => {
      if (words.length < said) words += piece.toString()
    })
    tool.once("error", reject)
    tool.once("close", (status) => {
      clearTimeout(late)
      if (status === 0) resolve()
      else reject(new NotAFilm(`${command} ${String(status)}: ${words.slice(0, said)}`))
    })
  })
}

async function output(command: "ffmpeg" | "ffprobe", args: readonly string[], most: number): Promise<Buffer> {
  const pieces: Buffer[] = []
  let size = 0
  await run(command, args, (piece) => {
    size += piece.length
    if (size > most) throw new NotAFilm("says too much")
    pieces.push(piece)
  })
  return Buffer.concat(pieces)
}

type Probed = {
  readonly format?: { readonly start_time?: string }
  readonly streams?: readonly {
    readonly width?: number
    readonly height?: number
    readonly codec_name?: string
    readonly color_space?: string
    readonly side_data_list?: readonly { readonly rotation?: number }[]
  }[]
  readonly packets?: readonly {
    readonly pts_time?: string
    readonly duration_time?: string
    readonly flags?: string
  }[]
}

export async function openFilm(file: string): Promise<Film> {
  const fields =
    "stream=width,height,codec_name,color_space:stream_side_data=rotation:packet=pts_time,duration_time,flags:format=start_time"
  const asked = ["-select_streams", "v:0", "-show_entries", fields, "-of", "json"]
  const {
    streams,
    format,
    packets = [],
  } = JSON.parse((await output("ffprobe", [...opened, ...asked, "-i", file], mostListed)).toString()) as Probed
  const { width = 0, height = 0, codec_name: codec, color_space: space, side_data_list: sides } = streams?.[0] ?? {}
  const frames = packets
    .filter(({ flags }) => flags?.includes("D") !== true)
    .map(({ pts_time: at, duration_time: lasts }) => ({ at: Number(at), lasts: Number(lasts ?? 0) }))
    .filter(({ at }) => Number.isFinite(at))
    .toSorted((a, b) => a.at - b.at)
  const [first, last] = [frames[0], frames.at(-1)]
  const start = Number(format?.start_time ?? 0) || 0
  if (packets.length > mostFrames) throw new NotAFilm("too many pictures")
  if (codec !== "h264" || width * height === 0 || width * height > mostPixels) throw new NotAFilm("not H.264")
  if (first === undefined || last === undefined || last.at - first.at > longest) throw new NotAFilm("no pictures")
  const turned = Math.abs(sides?.find(({ rotation }) => rotation !== undefined)?.rotation ?? 0) % 180 === 90
  const known = space !== undefined && space !== "unknown" && space !== "gbr"
  return {
    file,
    seconds: last.at + (Number.isFinite(last.lasts) ? last.lasts : 0) - start,
    width: turned ? height : width,
    height: turned ? width : height,
    matrix: known ? "auto" : Math.min(width, height) >= high ? "bt709" : "auto",
    shown: frames.map(({ at }) => at - start),
  }
}

const even = (side: number) => Math.max(2, 2 * Math.round(side / 2))

export async function reelOf({ file, width, height }: Film): Promise<Reel> {
  const wide = even(Math.min(width, Math.sqrt((area * width) / height)))
  const size = { width: wide, height: even((wide * height) / width) }
  const each = size.width * size.height
  const frames: Uint8Array[] = []
  let own = new Uint8Array(each)
  let filled = 0
  const filter = `fps=${String(rate)}:start_time=0,scale=${String(size.width)}:${String(size.height)}:flags=area,format=gray`
  const decoded = [...drawn, "-i", file, "-map", "0:v:0", "-t", String(longest), "-vf", filter]
  await run("ffmpeg", ["-nostdin", ...decoded, "-f", "rawvideo", "pipe:1"], (piece) => {
    for (let from = 0; from < piece.length;) {
      const part = piece.subarray(from, from + each - filled)
      own.set(part, filled)
      ;[from, filled] = [from + part.length, filled + part.length]
      if (filled < each) continue
      frames.push(own)
      ;[own, filled] = [new Uint8Array(each), 0]
    }
  })
  return { ...size, rate, frames }
}

function standingAt({ shown }: Film, second: number): number {
  let [low, top] = [0, shown.length - 1]
  while (low < top) {
    const middle = Math.ceil((low + top) / 2)
    if (shown[middle]! <= second + roundingSeconds) low = middle
    else top = middle - 1
  }
  return shown[low]!
}

const newline = 0x0a

function shotOf(ppm: Buffer): Shot {
  let at = 0
  const line = () => {
    const end = ppm.indexOf(newline, at)
    const text = ppm.subarray(at, end).toString()
    at = end + 1
    return text
  }
  if (ppm.length === 0 || line() !== "P6") throw new NotAFilm("no picture there")
  const [width = 0, height = 0] = line().split(" ").map(Number)
  line()
  return { rgb: new Uint8Array(ppm.subarray(at)), width, height }
}

export async function shotAt(film: Film, second: number, widest = Number.POSITIVE_INFINITY): Promise<Shot> {
  const at = Math.max(0, standingAt(film, second) - roundingSeconds / 2)
  const wide = film.width > widest ? String(even(widest)) : "iw"
  const filter = `scale=${wide}:-2:in_color_matrix=${film.matrix}:flags=${wide === "iw" ? "bicubic" : "area"}+accurate_rnd+full_chroma_int,format=rgb24`
  const input = [...drawn, "-ss", at.toFixed(6), "-i", film.file, "-map", "0:v:0", "-frames:v", "1"]
  return shotOf(
    await output(
      "ffmpeg",
      ["-nostdin", ...input, "-vf", filter, "-c:v", "ppm", "-f", "image2pipe", "pipe:1"],
      mostAsked,
    ),
  )
}
