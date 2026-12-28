import { airaFileCap, airaFilenameCap, airaSourceBytes, sourceBytes, type SourceBlock } from "@airdesign/catalog"
import { bytesOf, mediaTypeOf, type PixelSize } from "@airdesign/doom"

export type AttachmentDetails = {
  readonly name: string
  readonly bytes: number
  readonly kind: SourceBlock["type"]
}

export type Attachment = {
  readonly details: AttachmentDetails
  readonly source: SourceBlock
  readonly picture?: File
  readonly origin?: File
}

type FileRefusal = "type" | "size" | "budget" | "count" | "no-text" | "unreadable"

export const attachmentFileBytes = 12_000_000
export const attachmentAccept = ".pdf,.txt,.md,.markdown,.csv,.png,.jpg,.jpeg,.webp"

const documents: ReadonlySet<string> = new Set(["text/plain", "text/markdown", "text/x-markdown", "text/csv"])
const documentExtension = /\.(txt|md|markdown|csv)$/iu
const pictureExtension = /\.(png|jpe?g|webp)$/iu
const pictures: ReadonlySet<string> = new Set(["image/png", "image/jpeg", "image/webp"])
type PictureType = Extract<SourceBlock, { type: "image" }>["source"]["media_type"]

function pictureType(bytes: Uint8Array): PictureType | undefined {
  const type = mediaTypeOf(bytes)
  return type === "image/png" || type === "image/jpeg" || type === "image/webp" ? type : undefined
}

function base64(bytes: Uint8Array): string {
  let binary = ""
  for (let at = 0; at < bytes.length; at += 8192) {
    binary += String.fromCharCode(...bytes.subarray(at, at + 8192))
  }
  return btoa(binary)
}

function imageSource(bytes: Uint8Array, type: PictureType): SourceBlock {
  return { type: "image", source: { type: "base64", media_type: type, data: base64(bytes) } }
}

async function resizedImage(image: ImageBitmap, size: PixelSize, quality: number): Promise<Blob | null> {
  const canvas = document.createElement("canvas")
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext("2d")
  if (context === null) return null
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", quality))
}

const pictureShare = 0.72
const rawPicture = 72_000
const smallPicture = 50_000
const pictureSteps = [
  [1400, 0.82],
  [1000, 0.82],
  [700, 0.82],
  [700, 0.6],
  [500, 0.6],
  [360, 0.5],
] as const

async function readPicture(
  file: File,
  bytes: Uint8Array,
  room = Number.POSITIVE_INFINITY,
): Promise<SourceBlock | FileRefusal> {
  const type = pictureType(bytes)
  if (type === undefined) return "unreadable"
  if (bytes.byteLength <= Math.min(rawPicture, room)) return imageSource(bytes, type)
  const image = await createImageBitmap(file)
  try {
    for (const [edge, quality] of pictureSteps) {
      const scale = Math.min(1, edge / Math.max(image.width, image.height))
      const size = {
        width: Math.max(1, Math.round(image.width * scale)),
        height: Math.max(1, Math.round(image.height * scale)),
      }
      const blob = await resizedImage(image, size, quality)
      if (blob === null || blob.size > Math.min(smallPicture, room)) continue
      const compressed = new Uint8Array(await blob.arrayBuffer())
      const format = pictureType(compressed)
      if (format !== undefined) return imageSource(compressed, format)
    }
    return "budget"
  } finally {
    image.close()
  }
}

function decodeText(bytes: Uint8Array): string {
  const bom =
    bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8"
  return new TextDecoder(bom, { fatal: true }).decode(bytes)
}

async function readFile(file: File): Promise<Attachment | FileRefusal> {
  const pdf = file.type === "application/pdf" || /\.pdf$/iu.test(file.name)
  const document = documents.has(file.type) || documentExtension.test(file.name)
  const picture = pictures.has(file.type) || pictureExtension.test(file.name)
  if (!pdf && !document && !picture) return "type"
  if (file.size > attachmentFileBytes) return "size"
  if (document && !pdf && file.size > airaSourceBytes * 2) return "budget"
  const name = file.name.trim().slice(0, airaFilenameCap) || "Attachment"
  try {
    const bytes = new Uint8Array(await file.arrayBuffer())
    if (picture && !pdf && !document) {
      const source = await readPicture(file, bytes)
      return typeof source === "string"
        ? source
        : { details: { name, bytes: file.size, kind: "image" }, source, picture: new File([bytes], name), origin: file }
    }
    const contents = pdf
      ? await (await import("./aira-pdf")).readPdf(bytes, { bytesOf, textLimit: airaSourceBytes })
      : { text: decodeText(bytes) }
    if (typeof contents === "string") return contents
    if (contents.text.trim() === "" || contents.text.includes("\u0000")) return "unreadable"
    if (bytesOf(contents.text) > airaSourceBytes) return "budget"
    return {
      details: { name, bytes: file.size, kind: "document" },
      source: {
        type: "document",
        title: name,
        source: { type: "text", media_type: "text/plain", data: contents.text },
      },
    }
  } catch {
    return "unreadable"
  }
}

const bytesIn = (files: readonly Attachment[]) => sourceBytes(files.map(({ source }) => source))

async function sharingRoom(files: readonly Attachment[]): Promise<readonly Attachment[]> {
  const pictures = files.filter(({ picture }) => picture !== undefined).length
  if (pictures === 0 || bytesIn(files) <= airaSourceBytes) return files
  const taken = bytesIn(files.filter(({ picture }) => picture === undefined))
  const room = Math.floor(((airaSourceBytes - taken) * pictureShare) / pictures)
  return Promise.all(
    files.map(async (each) => {
      if (each.picture === undefined) return each
      const bytes = new Uint8Array(await each.picture.arrayBuffer())
      const source = await readPicture(each.picture, bytes, room).catch(() => "unreadable" as const)
      return typeof source === "string" ? each : { ...each, source }
    }),
  )
}

export async function readAttachments(
  kept: readonly Attachment[],
  added: readonly (File | Attachment)[],
): Promise<{ readonly files: readonly Attachment[]; readonly refusal: FileRefusal | undefined }> {
  const read = [...kept]
  let refusal: FileRefusal | undefined
  for (const file of added) {
    if (read.length === airaFileCap) {
      refusal ??= "count"
      break
    }
    const attachment = "details" in file ? file : await readFile(file)
    if (typeof attachment === "string") {
      refusal ??= attachment
      continue
    }
    read.push(attachment)
  }
  const files: Attachment[] = []
  for (const attachment of await sharingRoom(read)) {
    if (bytesIn([...files, attachment]) > airaSourceBytes) refusal ??= "budget"
    else files.push(attachment)
  }
  return { files, refusal }
}
