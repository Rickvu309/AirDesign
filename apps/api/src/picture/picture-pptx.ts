import { cleanSvg, jpegOrientation, limits, mediaSize, mediaTypeOf, type Doom } from "@airdesign/doom"
import { pptxFile, type Picture, type PptxSlide } from "@airdesign/pptx"
import { iconSvg } from "@airdesign/render/icon-svg"
import sharp from "sharp"

import type { Decoded } from "./picture-decode.js"

const iconScale = 4
const drawnSide = 1024
const jpegQuality = 90
const kept = { "image/png": "png", "image/jpeg": "jpeg", "image/gif": "gif" } as const

async function drawn(bytes: Uint8Array, w: number, h: number): Promise<Uint8Array> {
  const size = [w, h].map((side) => Math.max(1, Math.round(side)))
  const image = sharp(bytes, { limitInputPixels: limits.pixels }).resize(size[0], size[1], { fit: "fill" })
  return new Uint8Array(await image.png().toBuffer())
}

async function upright(jpeg: Uint8Array): Promise<Uint8Array> {
  const image = sharp(jpeg, { limitInputPixels: limits.pixels, failOn: "none" }).autoOrient()
  return new Uint8Array(await image.jpeg({ quality: jpegQuality, chromaSubsampling: "4:4:4" }).toBuffer())
}

async function assetPicture(bytes: Uint8Array | undefined): Promise<Picture | null> {
  const type = bytes === undefined ? null : mediaTypeOf(bytes)
  if (bytes === undefined || type === null) return null
  if (type === "image/svg+xml") {
    const clean = cleanSvg(bytes)
    if (!clean.ok) return null
    const { width: w, height: h } = clean.size
    const scale = Math.max(1, drawnSide / Math.max(w, h))
    return { bytes: await drawn(clean.bytes, w * scale, h * scale), type: "png", w, h, svg: clean.bytes }
  }
  const size = mediaSize(bytes)
  if (size === null) return null
  const { width: w, height: h } = size
  if (jpegOrientation(bytes) !== 1) return { bytes: await upright(bytes), type: "jpeg", w, h }
  if (type in kept) return { bytes, type: kept[type as keyof typeof kept], w, h }
  return { bytes: await drawn(bytes, w, h), type: "png", w, h }
}

async function iconPicture(
  svg: string | null,
  box: { readonly w: number; readonly h: number },
): Promise<Picture | null> {
  if (svg === null) return null
  const scale = Math.min(iconScale, drawnSide / Math.max(box.w, box.h, 1))
  const [w, h] = [box.w * scale, box.h * scale]
  const bytes = new TextEncoder().encode(svg)
  return { bytes: await drawn(bytes, w, h), type: "png", w, h, svg: bytes }
}

export async function pptxOf(
  fold: Doom,
  slides: readonly PptxSlide[],
  asset: (name: string) => Promise<Uint8Array | undefined>,
): Promise<Uint8Array> {
  let unread = false
  const file = await pptxFile(fold, slides, {
    asset: async (name) => {
      const bytes = await asset(name).catch(() => {
        unread = true
        return undefined
      })
      return assetPicture(bytes)
    },
    icon: async (node) => iconPicture(await iconSvg(node), node.box),
  })
  if (unread) throw new Error("asset")
  return file
}

export async function pngBytes({ width, height, rgba }: Decoded): Promise<Uint8Array> {
  return new Uint8Array(
    await sharp(rgba, { raw: { width, height, channels: 4 } })
      .png()
      .toBuffer(),
  )
}
