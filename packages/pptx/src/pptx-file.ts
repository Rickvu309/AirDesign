import * as doom from "@airdesign/doom"
import { writePptx, type PptxSlide } from "./pptx-package.js"
import { assetKey, iconKey, type Picture } from "./pptx-slide.js"

export type PictureSources = {
  readonly asset: (asset: string) => Promise<Picture | null>
  readonly icon: (node: doom.Resolved) => Promise<Picture | null>
}

function embeddedPicture(bytes: Uint8Array): Picture | null {
  const size = doom.mediaSize(bytes)
  return size === null ? null : { bytes, type: "png", w: size.width, h: size.height }
}

export async function pptxFile(
  view: doom.Doom,
  slides: readonly PptxSlide[],
  sources: PictureSources,
): Promise<Uint8Array> {
  const pictures = new Map<string, Picture>()
  const assets = new Set<string>()
  const jobs: Promise<void>[] = []
  const keep = (key: string, load: () => Promise<Picture | null>) =>
    jobs.push(
      Promise.resolve()
        .then(load)
        .catch(() => null)
        .then((picture) => void (picture !== null && pictures.set(key, picture))),
    )
  const want = (paints: readonly doom.ResolvedPaint[]) => {
    for (const paint of paints) {
      if (paint.kind !== "image" || assets.has(paint.asset)) continue
      assets.add(paint.asset)
      const embedded = doom.embeddedPng(paint.asset)
      keep(assetKey(paint.asset), () =>
        embedded === null ? sources.asset(paint.asset) : Promise.resolve(embeddedPicture(embedded)),
      )
    }
  }
  const walk = (node: doom.Resolved): void => {
    want(node.fills)
    if (doom.inKindTable(node.geometry)) keep(iconKey(node.id), () => sources.icon(node))
    node.children.forEach(walk)
  }
  for (const slide of slides) {
    want(slide.background)
    slide.nodes.forEach(walk)
  }
  await Promise.all(jobs)
  return writePptx({ view, slides, pictures })
}
