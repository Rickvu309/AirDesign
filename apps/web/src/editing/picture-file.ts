import {
  acceptedMedia,
  type Hex,
  inkBox,
  inkDrawSize,
  svgToInk,
  type AcceptedMedia,
  type MediaType,
  type PixelSize,
} from "@airdesign/doom"
import { brandColor } from "@airdesign/taste"

type PictureRefusal = "type" | "size" | "unread"

export type PictureFile = {
  readonly bytes: Uint8Array
  readonly type: MediaType
  readonly width: number
  readonly height: number
  readonly alpha: boolean
}

async function vector(taken: AcceptedMedia): Promise<HTMLImageElement> {
  const image = new Image()
  const url = URL.createObjectURL(new Blob([new Uint8Array(taken.bytes)], { type: taken.type }))
  try {
    image.src = url
    await image.decode()
    return image
  } finally {
    URL.revokeObjectURL(url)
  }
}

function inkOf(source: CanvasImageSource, size: PixelSize) {
  const canvas = new OffscreenCanvas(size.width, size.height)
  const context = canvas.getContext("2d")
  context?.drawImage(source, 0, 0, size.width, size.height)
  const pixels = context?.getImageData(0, 0, size.width, size.height).data
  const ink = pixels === undefined ? null : inkBox(pixels, size.width, size.height, 4)
  return ink === null || (ink.w === size.width && ink.h === size.height) ? null : ink
}

async function cutRaster(taken: PictureFile, bitmap: ImageBitmap): Promise<PictureFile> {
  const ink = inkOf(bitmap, taken)
  if (ink === null) return taken
  const cut = new OffscreenCanvas(ink.w, ink.h)
  cut.getContext("2d")?.drawImage(bitmap, -ink.x, -ink.y)
  const bytes = new Uint8Array(await (await cut.convertToBlob({ type: "image/png" })).arrayBuffer())
  const again = acceptedMedia(bytes)
  return typeof again === "string" ? taken : again
}

function cutVector(taken: AcceptedMedia, image: HTMLImageElement): PictureFile {
  const size = inkDrawSize(taken)
  const ink = inkOf(image, size)
  if (ink === null) return taken
  const again = acceptedMedia(svgToInk(taken.bytes, ink, size))
  return typeof again === "string" ? taken : again
}

async function cutToInk(taken: AcceptedMedia): Promise<PictureFile | PictureRefusal> {
  if (taken.type === "image/svg+xml") {
    const image = await vector(taken).catch(() => null)
    if (image === null) return "unread"
    try {
      return cutVector(taken, image)
    } catch {
      return taken
    }
  }
  const bitmap = await createImageBitmap(new Blob([new Uint8Array(taken.bytes)], { type: taken.type })).catch(
    () => null,
  )
  if (bitmap === null) return "unread"
  const shown = { ...taken, width: bitmap.width, height: bitmap.height }
  try {
    return taken.alpha && taken.type !== "image/gif" ? await cutRaster(shown, bitmap) : shown
  } catch {
    return shown
  } finally {
    bitmap.close()
  }
}

export async function readPicture(file: Blob): Promise<PictureFile | PictureRefusal> {
  const taken = acceptedMedia(new Uint8Array(await file.arrayBuffer()))
  return typeof taken === "string" ? taken : cutToInk(taken)
}

export async function rasterOf(picture: PictureFile, longest: number): Promise<PictureFile> {
  if (picture.type !== "image/svg+xml") return picture
  const image = await vector(picture)
  const scale = longest / Math.max(picture.width, picture.height)
  const canvas = new OffscreenCanvas(
    Math.max(1, Math.round(picture.width * scale)),
    Math.max(1, Math.round(picture.height * scale)),
  )
  canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height)
  const bytes = new Uint8Array(await (await canvas.convertToBlob({ type: "image/png" })).arrayBuffer())
  return { bytes, type: "image/png", width: canvas.width, height: canvas.height, alpha: true }
}

const colorSide = 160

export async function picturePixels(bytes: Uint8Array): Promise<Uint8ClampedArray | undefined> {
  const taken = acceptedMedia(bytes)
  if (typeof taken === "string") return undefined
  const source =
    taken.type === "image/svg+xml"
      ? await vector(taken).catch(() => null)
      : await createImageBitmap(new Blob([new Uint8Array(taken.bytes)], { type: taken.type })).catch(() => null)
  if (source === null) return undefined
  try {
    const scale = Math.min(1, colorSide / Math.max(taken.width, taken.height))
    const width = Math.max(1, Math.round(taken.width * scale))
    const height = Math.max(1, Math.round(taken.height * scale))
    const context = new OffscreenCanvas(width, height).getContext("2d")
    context?.drawImage(source, 0, 0, width, height)
    return context?.getImageData(0, 0, width, height).data
  } finally {
    if (source instanceof ImageBitmap) source.close()
  }
}

export async function pictureColor(bytes: Uint8Array): Promise<Hex | undefined> {
  const pixels = await picturePixels(bytes)
  return pixels === undefined ? undefined : brandColor(pixels, 4)
}
