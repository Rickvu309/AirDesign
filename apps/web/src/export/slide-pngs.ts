import { exportBaseName, pngSize } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { waitForDoomFonts } from "@airdesign/render"
import { paperOf } from "@airdesign/taste"
import { slideCaptureSession } from "@/editing/slide-capture"
import { unresolvedAssets } from "@/editing/slide-screenshot-report"

export type PngFile = { readonly name: string; readonly bytes: Uint8Array<ArrayBuffer> }

export type ExportProgress = { readonly done: number; readonly total: number }

export async function slidePngs(
  view: doom.Doom,
  slides: readonly { readonly id: doom.NodeId; readonly name: string }[],
  assetUrl: (asset: string) => string | undefined,
  signal: AbortSignal,
  onProgress?: (progress: ExportProgress) => void,
): Promise<readonly PngFile[] | "paint" | "fonts"> {
  if (slides.length === 0) return []
  signal.throwIfAborted()
  if (
    !(await waitForDoomFonts(
      document,
      view,
      slides.map((slide) => slide.id),
      true,
    ))
  )
    return "fonts"
  signal.throwIfAborted()
  const { size } = doom.deckOf(view)
  const { w: width } = pngSize(size, paperOf(size))
  const height = Math.ceil((width * size.h) / size.w)
  const session = slideCaptureSession(width, height)
  const files: PngFile[] = []
  try {
    for (const slide of slides) {
      signal.throwIfAborted()
      if (unresolvedAssets(view, slide.id, assetUrl).length > 0) return "paint"
      const canvas = await session.capture(view, slide.id, assetUrl)
      signal.throwIfAborted()
      if (canvas === null || canvas === "fonts") return canvas ?? "paint"
      const blob = await canvas.convertToBlob({ type: "image/png" })
      signal.throwIfAborted()
      files.push({ name: slide.name, bytes: new Uint8Array(await blob.arrayBuffer()) })
      onProgress?.({ done: files.length, total: slides.length })
    }
    return files
  } finally {
    session.close()
  }
}

export type Saved = { readonly blob: Blob; readonly name: string }

function yieldTask(): Promise<void> {
  return new Promise((resolve) => {
    const channel = new MessageChannel()
    channel.port1.onmessage = () => {
      channel.port1.close()
      resolve()
    }
    channel.port2.postMessage(undefined)
  })
}

const crcTable = (() => {
  const table = new Uint32Array(256)
  for (let i = 0; i < 256; i += 1) {
    let c = i
    for (let bit = 0; bit < 8; bit += 1) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[i] = c >>> 0
  }
  return table
})()

const crcChunkBytes = 512 * 1024

async function crc32Async(bytes: Uint8Array, signal?: AbortSignal): Promise<number> {
  let crc = 0xffffffff
  for (let start = 0; start < bytes.length; start += crcChunkBytes) {
    signal?.throwIfAborted()
    const end = Math.min(bytes.length, start + crcChunkBytes)
    for (let at = start; at < end; at += 1) crc = crcTable[(crc ^ bytes[at]!) & 0xff]! ^ (crc >>> 8)
    await yieldTask()
  }
  return (crc ^ 0xffffffff) >>> 0
}

async function storedZipBlob(files: readonly PngFile[], signal?: AbortSignal): Promise<Blob> {
  const encoder = new TextEncoder()
  const parts: Uint8Array<ArrayBuffer>[] = []
  const central: Uint8Array<ArrayBuffer>[] = []
  let offset = 0
  for (const file of files) {
    signal?.throwIfAborted()
    const name = encoder.encode(file.name)
    const size = file.bytes.length
    const crc = await crc32Async(file.bytes, signal)
    const local = new Uint8Array(30 + name.length)
    const localView = new DataView(local.buffer)
    localView.setUint32(0, 0x04034b50, true)
    localView.setUint16(4, 20, true)
    localView.setUint16(6, 0x0800, true)
    localView.setUint16(12, 0x0021, true)
    localView.setUint32(14, crc, true)
    localView.setUint32(18, size, true)
    localView.setUint32(22, size, true)
    localView.setUint16(26, name.length, true)
    local.set(name, 30)
    parts.push(local, file.bytes)

    const entry = new Uint8Array(46 + name.length)
    const entryView = new DataView(entry.buffer)
    entryView.setUint32(0, 0x02014b50, true)
    entryView.setUint16(4, 20, true)
    entryView.setUint16(6, 20, true)
    entryView.setUint16(8, 0x0800, true)
    entryView.setUint16(14, 0x0021, true)
    entryView.setUint32(16, crc, true)
    entryView.setUint32(20, size, true)
    entryView.setUint32(24, size, true)
    entryView.setUint16(28, name.length, true)
    entryView.setUint32(42, offset, true)
    entry.set(name, 46)
    central.push(entry)
    offset += local.length + size
  }
  signal?.throwIfAborted()
  let centralSize = 0
  for (const entry of central) {
    parts.push(entry)
    centralSize += entry.length
  }
  const end = new Uint8Array(22)
  const endView = new DataView(end.buffer)
  endView.setUint32(0, 0x06054b50, true)
  endView.setUint16(8, files.length, true)
  endView.setUint16(10, files.length, true)
  endView.setUint32(12, centralSize, true)
  endView.setUint32(16, offset, true)
  parts.push(end)
  return new Blob(parts, { type: "application/zip" })
}

export async function pngDownload(
  deck: string,
  product: doom.Product,
  files: readonly PngFile[],
  signal?: AbortSignal,
): Promise<Saved> {
  const [only] = files
  if (only !== undefined && files.length === 1)
    return { blob: new Blob([only.bytes], { type: "image/png" }), name: only.name }
  return {
    blob: await storedZipBlob(files, signal),
    name: `${exportBaseName(deck, product)}.zip`,
  }
}
