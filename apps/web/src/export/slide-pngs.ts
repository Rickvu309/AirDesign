import * as doom from "@airdesign/doom"
import { slideCanvas } from "@/editing/slide-capture"
import { unresolvedAssets } from "@/editing/slide-screenshot-report"
import { exportBaseName } from "@/export/export-file-name"

export type SlideSize = { readonly w: number; readonly h: number }

export type PngFile = { readonly name: string; readonly bytes: Uint8Array<ArrayBuffer> }

const canvasArea = 16_777_216
const canvasSide = 16_384

export function pngSize(size: SlideSize): SlideSize {
  const scale = Math.min(2, Math.sqrt(canvasArea / (size.w * size.h)), canvasSide / size.w, canvasSide / size.h)
  const w = Math.floor(size.w * scale)
  return { w, h: Math.ceil((w * size.h) / size.w) }
}

export function pngName(deck: string, number: number, count: number): string {
  return `${exportBaseName(deck)} ${String(number).padStart(String(count).length, "0")}.png`
}

export async function slidePngs(
  view: doom.Doom,
  slides: readonly { readonly id: doom.NodeId; readonly name: string }[],
  assetUrl: (asset: string) => string | undefined,
  signal: AbortSignal,
): Promise<readonly PngFile[] | "paint" | "fonts"> {
  const { w: width } = pngSize(doom.deckOf(view).size)
  const files: PngFile[] = []
  for (const slide of slides) {
    if (unresolvedAssets(view, slide.id, assetUrl).length > 0) return "paint"
    const canvas = await slideCanvas(view, slide.id, assetUrl, width, true)
    signal.throwIfAborted()
    if (canvas === null || canvas === "fonts") return canvas ?? "paint"
    const blob = await canvas.convertToBlob({ type: "image/png" })
    files.push({ name: slide.name, bytes: new Uint8Array(await blob.arrayBuffer()) })
  }
  return files
}

export type Saved = { readonly blob: Blob; readonly name: string }

export async function pngDownload(deck: string, files: readonly PngFile[]): Promise<Saved> {
  const [only] = files
  if (only !== undefined && files.length === 1)
    return { blob: new Blob([only.bytes], { type: "image/png" }), name: only.name }
  const { zipSync } = await import("fflate")
  const zipped = zipSync(Object.fromEntries(files.map((file) => [file.name, [file.bytes, { level: 0 }]])))
  return { blob: new Blob([new Uint8Array(zipped)], { type: "application/zip" }), name: `${exportBaseName(deck)}.zip` }
}

export function saveFile({ blob, name }: Saved): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
