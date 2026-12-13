import * as doom from "@airdesign/doom"
import { exportBaseName } from "@/export/export-file-name"
import { kindXml } from "@/export/pptx-kinds"
import { writePptx, type PptxSlide } from "@/export/pptx-package"
import { assetKey, iconKey, type Picture } from "@/export/pptx-slide"

type AssetUrl = (asset: string) => string | undefined

const kept = new Set(["image/png", "image/jpeg", "image/gif"])
const iconScale = 4
const iconLimit = 1024
const pptxType = "application/vnd.openxmlformats-officedocument.presentationml.presentation"

async function drawn(source: Blob, w: number, h: number): Promise<Uint8Array> {
  const url = URL.createObjectURL(source)
  try {
    const picture = new Image()
    picture.src = url
    await picture.decode()
    const canvas = document.createElement("canvas")
    canvas.width = Math.max(1, Math.round(w))
    canvas.height = Math.max(1, Math.round(h))
    canvas.getContext("2d")?.drawImage(picture, 0, 0, canvas.width, canvas.height)
    const png = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"))
    if (png === null) throw new Error("no picture")
    return new Uint8Array(await png.arrayBuffer())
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
    const picture = {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      type,
      w: bitmap.width,
      h: bitmap.height,
    } as const
    bitmap.close()
    return picture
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

function embeddedPicture(bytes: Uint8Array): Picture | null {
  const size = doom.mediaSize(bytes)
  return size === null ? null : { bytes, type: "png", w: size.width, h: size.height }
}

async function iconPicture(svg: string, w: number, h: number): Promise<Picture> {
  const scale = Math.min(iconScale, iconLimit / Math.max(w, h, 1))
  const blob = new Blob([svg], { type: "image/svg+xml" })
  const bytes = await drawn(blob, w * scale, h * scale)
  return { bytes, type: "png", w: w * scale, h: h * scale, svg: new TextEncoder().encode(svg) }
}

export async function pptxFile(
  view: doom.Doom,
  slides: readonly PptxSlide[],
  sheet: Element,
  assetUrl: AssetUrl,
): Promise<Uint8Array> {
  const pictures = new Map<string, Picture>()
  const loads = new Map<string, Promise<Picture | null>>()
  const icons = new Map<string, Promise<Picture | null>>()
  const jobs: Promise<void>[] = []
  const want = (paints: readonly doom.ResolvedPaint[]) => {
    for (const paint of paints) {
      if (paint.kind !== "image" || loads.has(paint.asset)) continue
      const embedded = doom.embeddedPng(paint.asset)
      const url = embedded === null ? assetUrl(paint.asset) : undefined
      const load =
        embedded !== null
          ? Promise.resolve(embeddedPicture(embedded))
          : url === undefined
            ? Promise.resolve(null)
            : assetPicture(url).catch(() => null)
      loads.set(paint.asset, load)
      jobs.push(load.then((picture) => void (picture !== null && pictures.set(assetKey(paint.asset), picture))))
    }
  }
  for (const slide of slides) {
    const page = sheet.querySelector(`[data-print-page="${CSS.escape(slide.id)}"]`) ?? sheet
    want(slide.background)
    const walk = (node: doom.Resolved): void => {
      want(node.fills)
      const own = kindXml(node)
      if (own !== undefined) {
        const svg = own.svg(page, node)
        if (svg !== undefined) {
          const key = `${svg}|${node.box.w}|${node.box.h}`
          let load = icons.get(key)
          if (load === undefined) icons.set(key, (load = iconPicture(svg, node.box.w, node.box.h).catch(() => null)))
          jobs.push(load.then((picture) => void (picture !== null && pictures.set(iconKey(node.id), picture))))
        }
      }
      node.children.forEach(walk)
    }
    slide.nodes.forEach(walk)
  }
  await Promise.all(jobs)
  return writePptx({ view, slides, pictures })
}

export function downloadPptx(bytes: Uint8Array, name: string): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: pptxType }))
  const link = document.createElement("a")
  link.href = url
  link.download = `${exportBaseName(name)}.pptx`
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}
