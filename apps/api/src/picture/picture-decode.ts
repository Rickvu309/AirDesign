import { limits } from "@airdesign/doom"
import sharp from "sharp"

export type Decoded = { readonly width: number; readonly height: number; readonly rgba: Uint8Array }

export async function decodePicture(
  bytes: Uint8Array,
  size: { readonly w: number; readonly h: number } | undefined,
): Promise<Decoded | undefined> {
  try {
    let image = sharp(bytes, { limitInputPixels: limits.pixels, animated: false })
    if (size !== undefined) {
      const [w, h] = [Math.ceil(size.w), Math.ceil(size.h)]
      const shrink = Math.min(1, Math.sqrt(limits.pixels / (w * h)))
      image = image.resize(Math.max(1, Math.floor(w * shrink)), Math.max(1, Math.floor(h * shrink)), { fit: "fill" })
    }
    const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    return { width: info.width, height: info.height, rgba: new Uint8Array(data.buffer, data.byteOffset, data.length) }
  } catch {
    return undefined
  }
}
