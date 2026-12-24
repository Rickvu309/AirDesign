import { exportBaseName } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import type { Picture, PictureSources } from "@airdesign/pptx"

type AssetUrl = (asset: string) => string | undefined

const kept = new Set(["image/png", "image/jpeg", "image/gif"])
const iconScale = 4
const iconLimit = 1024
const jpegQuality = 0.9
const pptxType = "application/vnd.openxmlformats-officedocument.presentationml.presentation"

async function drawn(source: Blob, w: number, h: number, type = "image/png"): Promise<Uint8Array> {
  const url = URL.createObjectURL(source)
  try {
    const picture = new Image()
    picture.src = url
    await picture.decode()
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(w))
    canvas.height = Math.max(1, Math.round(h))
    canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height)
    const made = await new Promise<Blob | null>((done) => canvas.toBlob(done, type, jpegQuality))
    if (made === null) throw new Error("no picture")
    return new Uint8Array(await made.arrayBuffer())
  } finally {
    URL.revokeObjectURL(url)
  }
}

async function assetPicture(url: string): Promise<Picture> {
  const blob = await (await fetch(url)).blob()
  const bitmap = await createImageBitmap(blob).catch(() => null)
  const svg = blob.type === "image/svg+xml"
  if (bitmap !== null && kept.has(blob.type)) {
    const type = blob.type === "image/png" ? "png" : blob.type === "image/gif" ? "gif" : "jpeg"
    const { width: w, height: h } = bitmap
    bitmap.close()
    const stored = new Uint8Array(await blob.arrayBuffer())
    const turned = doom.jpegOrientation(stored) !== 1
    return { bytes: turned ? await drawn(blob, w, h, blob.type) : stored, type, w, h }
  }
  const probe = new Image()
  probe.src = url
  await probe.decode()
  const w = bitmap?.width ?? probe.naturalWidth
  const h = bitmap?.height ?? probe.naturalHeight
  bitmap?.close()
  const scale = svg ? Math.max(1, iconLimit / Math.max(w, h)) : 1
  const bytes = await drawn(blob, w * scale, h * scale)
  return { bytes, type: "png", w, h, ...(svg ? { svg: new Uint8Array(await blob.arrayBuffer()) } : {}) }
}

async function iconPicture(svg: string, w: number, h: number): Promise<Picture> {
  const scale = Math.min(iconScale, iconLimit / Math.max(w, h, 1))
  const blob = new Blob([svg], { type: "image/svg+xml" })
  const bytes = await drawn(blob, w * scale, h * scale)
  return { bytes, type: "png", w: w * scale, h: h * scale, svg: new TextEncoder().encode(svg) }
}

function paintedSvg(sheet: Element, node: doom.Resolved): string | undefined {
  const art = sheet.querySelector(`[data-print-page] [data-node="${CSS.escape(node.id)}"] svg`)
  if (art === null) return undefined
  const copy = art.cloneNode(true) as SVGElement
  copy.removeAttribute("style")
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg")
  return new XMLSerializer().serializeToString(copy)
}

export function sheetPictures(sheet: Element, assetUrl: AssetUrl): PictureSources {
  const icons = new Map<string, Promise<Picture | null>>()
  return {
    asset: async (asset) => {
      const url = assetUrl(asset)
      return url === undefined ? null : assetPicture(url)
    },
    icon: async (node) => {
      const svg = paintedSvg(sheet, node)
      if (svg === undefined) return null
      const key = `${svg}|${node.box.w}|${node.box.h}`
      let load = icons.get(key)
      if (load === undefined) icons.set(key, (load = iconPicture(svg, node.box.w, node.box.h).catch(() => null)))
      return load
    },
  }
}

export function downloadPptx(bytes: Uint8Array, name: string, product: doom.Product): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: pptxType }))
  const link = document.createElement("a")
  link.href = url
  link.download = `${exportBaseName(name, product)}.pptx`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
