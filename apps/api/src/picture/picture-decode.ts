import { limits } from "@airdesign/doom"
import sharp from "sharp"

export type Decoded = { readonly width: number; readonly height: number; readonly rgba: Uint8Array }

export async function decodePicture(
  bytes: Uint8Array,
  size: { readonly w: number; readonly h: number } | undefined,
): Promise<Decoded | undefined> {
  try {
    let image = sharp(bytes, { limitInputPixels: limits.pixels, animated: false })
    if (size !== undefined) image = image.resize(Math.ceil(size.w), Math.ceil(size.h), { fit: "fill" })
    const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    return { width: info.width, height: info.height, rgba: new Uint8Array(data.buffer, data.byteOffset, data.length) }
  } catch {
    return undefined
  }
}
