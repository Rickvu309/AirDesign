import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { acceptedMedia, cleanSvg, inkBox, inkDrawSize, mediaTypeOf, svgSignature, svgToInk } from "@airdesign/doom"
import { plainSvg } from "@airdesign/pdf"
import sharp from "sharp"

import type { Crop, PictureAsked, PictureDone, PictureReady } from "./svg-draw.js"

const memoryBytes = Number(process.argv[2]) * 1_048_576

setInterval(() => {
  if (process.memoryUsage.rss() > memoryBytes) process.kill(process.pid, "SIGKILL")
}, 25).unref()

const trusted: ReadonlySet<string> = new Set(
  JSON.parse(readFileSync(new URL("../../logos/trusted-logos.json", import.meta.url), "utf8")) as string[],
)

const answer = (done: PictureDone | PictureReady) => process.send?.(done)

const bytesOf = (data: Buffer) => new Uint8Array(data.buffer, data.byteOffset, data.length)

type Asked<Op extends PictureAsked["op"]> = Extract<PictureAsked, { readonly op: Op }>

async function croppedOf(bytes: Uint8Array, density: number, crop: Crop | undefined) {
  const read = sharp(bytes, { density, limitInputPixels: false }).autoOrient()
  if (crop === undefined) return read
  const { autoOrient } = await sharp(bytes, { density, limitInputPixels: false }).metadata()
  if (crop.x + crop.w > autoOrient.width || crop.y + crop.h > autoOrient.height) throw new RangeError("crop")
  return read.extract({ left: crop.x, top: crop.y, width: crop.w, height: crop.h })
}

async function rgbaOf(
  bytes: Uint8Array,
  density: number,
  width: number,
  height: number,
  fit: "fill" | "inside",
  crop?: Crop,
) {
  const read = await croppedOf(bytes, density, crop)
  const { data, info } = await read
    .resize(width, height, { fit })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true })
  return { rgba: bytesOf(data), width: info.width, height: info.height }
}

async function drawn(asked: Asked<"draw">): Promise<PictureDone> {
  return {
    id: asked.id,
    ...(await rgbaOf(asked.bytes, asked.density, asked.width, asked.height, asked.fit, asked.crop)),
  }
}

async function cut(asked: Asked<"cut">): Promise<PictureDone> {
  const read = () => sharp(asked.bytes, { limitInputPixels: asked.pixels })
  const { data, info } = await read().ensureAlpha().extractChannel(3).raw().toBuffer({ resolveWithObject: true })
  const ink = inkBox(data, info.width, info.height, 1)
  const whole = ink === null || (ink.w === info.width && ink.h === info.height)
  if (whole) return { id: asked.id, width: info.width, height: info.height, ink }
  const piece = { left: ink.x, top: ink.y, width: ink.w, height: ink.h }
  const cropped = await read().extract(piece).png().toBuffer()
  return { id: asked.id, width: info.width, height: info.height, ink, cut: bytesOf(cropped) }
}

function svgOf(bytes: Uint8Array) {
  const taken = acceptedMedia(bytes)
  if (typeof taken === "string") return { refusal: taken }
  return taken.type === "image/svg+xml" ? taken : { refusal: "type" as const }
}

async function accept(asked: Asked<"accept">): Promise<PictureDone> {
  const taken = svgOf(asked.bytes)
  if ("refusal" in taken) return { id: asked.id, ...taken }
  const size = inkDrawSize(taken)
  const drawn = await rgbaOf(taken.bytes, (72 * size.width) / taken.width, size.width, size.height, "fill")
  const ink = inkBox(drawn.rgba, drawn.width, drawn.height, 4)
  const whole = ink === null || (ink.w === drawn.width && ink.h === drawn.height)
  const again = whole ? taken : acceptedMedia(svgToInk(taken.bytes, ink, drawn))
  const kept = typeof again === "string" ? taken : again
  return { id: asked.id, bytes: kept.bytes, width: kept.width, height: kept.height }
}

function shownSvg(bytes: Uint8Array) {
  if (mediaTypeOf(bytes) !== "image/svg+xml") return { refusal: "type" as const }
  const clean = cleanSvg(bytes)
  return clean.ok ? { bytes: clean.bytes, ...clean.size } : { refusal: clean.refusal }
}

async function size(asked: Asked<"size">): Promise<PictureDone> {
  const taken = shownSvg(asked.bytes)
  return "refusal" in taken
    ? { id: asked.id, ...taken }
    : { id: asked.id, bytes: new Uint8Array(), width: taken.width, height: taken.height }
}

async function plain({ id, bytes, room }: Asked<"plain">): Promise<PictureDone> {
  const taken = shownSvg(bytes)
  if ("refusal" in taken) return { id, ...taken }
  return plainSvg(taken.bytes, room) ? { id, kind: "svg", bytes: taken.bytes } : { id, refusal: "type" }
}

async function view(asked: Asked<"view">): Promise<PictureDone> {
  const taken = shownSvg(asked.bytes)
  if ("refusal" in taken) return { id: asked.id, ...taken }
  const signature = svgSignature(taken.bytes)
  const known = signature !== null && trusted.has(createHash("sha256").update(signature).digest("hex").slice(0, 32))
  if (known) return { id: asked.id, kind: "svg", bytes: taken.bytes }
  const scale = asked.side / Math.max(taken.width, taken.height)
  const width = Math.max(1, Math.round(taken.width * scale))
  const height = Math.max(1, Math.round(taken.height * scale))
  const png = await sharp(taken.bytes, { density: 72 * scale, limitInputPixels: false })
    .resize(width, height, { fit: "fill" })
    .png()
    .toBuffer()
  return { id: asked.id, kind: "png", bytes: bytesOf(png), width, height }
}

const profileMost = 4_096

function moves({ buffer, byteOffset, length }: Uint8Array): boolean {
  const bytes = Buffer.from(buffer, byteOffset, length)
  return bytes.subarray(0, Math.max(0, bytes.indexOf("IDAT"))).includes("acTL")
}

async function shrink(asked: Asked<"shrink">): Promise<PictureDone> {
  const read = () => sharp(asked.bytes, { limitInputPixels: asked.pixels })
  const { pages = 1, space, icc } = await read().metadata()
  if (pages > 1 || moves(asked.bytes)) return { id: asked.id, whole: true }
  const fitted = read().autoOrient().resize(asked.width, asked.height, { fit: "outside", withoutEnlargement: true })
  const wide = space === "srgb" && icc !== undefined && icc.length <= profileMost
  const small = await (wide ? fitted.keepIccProfile() : fitted).webp({ quality: 80, effort: 2 }).toBuffer()
  return { id: asked.id, small: bytesOf(small) }
}

const jobs = { draw: drawn, cut, accept, size, plain, view, shrink } as const

const read: ReadonlySet<PictureAsked["op"]> = new Set(["accept", "cut", "size", "plain", "view"])

const words = new TextEncoder().encode(
  '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><text y="8">A</text></svg>',
)
const ready = () => void answer({ ready: true })
const loaded = sharp(words).raw().toBuffer().then(ready, ready)

process.on("message", (asked: Exclude<PictureAsked, { readonly op: "photo" }>) => {
  const run = jobs[asked.op] as (asked: PictureAsked) => Promise<PictureDone>
  const failed: PictureDone = read.has(asked.op) ? { id: asked.id, refusal: "type" } : { id: asked.id, failed: true }
  loaded.then(() => run(asked)).then(answer, () => answer(failed))
})
