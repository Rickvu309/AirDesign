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
}

export type FileRefusal = "type" | "size" | "budget" | "count" | "no-text" | "unreadable"

export const attachmentFileBytes = 12_000_000
export const attachmentAccept = ".pdf,.txt,.md,.markdown,.csv,.png,.jpg,.jpeg,.webp"

const documents: ReadonlySet<string> = new Set(["text/plain", "text/markdown", "text/x-markdown", "text/csv"])
const documentExtension = /\.(txt|md|markdown|csv)$/iu
const pictureExtension = /\.(png|jpe?g|webp)$/iu
const pictures: ReadonlySet<string> = new Set(["image/png", "image/jpeg", "image/webp"])
type PictureType = Extract<SourceBlock, { type: "image" }>["source"]["media_type"]

function pictureType(bytes: Uint8Array): PictureType | undefined {
  const type = mediaTypeOf(bytes)
  if (type === "image/png" || type === "image/jpeg") return type
  const header = new TextDecoder().decode(bytes.subarray(0, 12))
  return header.startsWith("RIFF") && header.endsWith("WEBP") ? "image/webp" : undefined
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

async function resizedImage(image: ImageBitmap, size: PixelSize): Promise<Blob | null> {
  const canvas = document.createElement("canvas")
  canvas.width = size.width
  canvas.height = size.height
  const context = canvas.getContext("2d")
  if (context === null) return null
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve) => canvas.toBlob(resolve, "image/webp", 0.82))
}

async function readPicture(file: File, bytes: Uint8Array): Promise<SourceBlock | FileRefusal> {
  const type = pictureType(bytes)
  if (type === undefined) return "unreadable"
  if (bytes.byteLength <= 72_000) return imageSource(bytes, type)
  const image = await createImageBitmap(file)
  try {
    for (const edge of [1400, 1000, 700]) {
      const scale = Math.min(1, edge / Math.max(image.width, image.height))
      const blob = await resizedImage(image, {
        width: Math.max(1, Math.round(image.width * scale)),
        height: Math.max(1, Math.round(image.height * scale)),
      })
      if (blob === null || blob.size > 50_000) continue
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
      return typeof source === "string" ? source : { details: { name, bytes: file.size, kind: "image" }, source }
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

export async function readAttachments(
  kept: readonly Attachment[],
  added: readonly File[],
): Promise<{ readonly files: readonly Attachment[]; readonly refusal: FileRefusal | undefined }> {
  const files = [...kept]
  let refusal: FileRefusal | undefined
  for (const file of added) {
    if (files.length === airaFileCap) {
      refusal ??= "count"
      break
    }
    const attachment = await readFile(file)
    if (typeof attachment === "string") {
      refusal ??= attachment
      continue
    }
    if (sourceBytes([...files.map(({ source }) => source), attachment.source]) > airaSourceBytes) {
      refusal ??= "budget"
      continue
    }
    files.push(attachment)
  }
  return { files, refusal }
}
