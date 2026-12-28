import { screenshotBytes as screenshotLimit } from "@airdesign/catalog"
import { paintFrame } from "./paint-frames"

const screenshotQualities = [0.85, 0.6] as const

function base64(bytes: Uint8Array): string {
  let text = ""
  for (let at = 0; at < bytes.length; at += 0x8000) text += String.fromCharCode(...bytes.subarray(at, at + 0x8000))
  return btoa(text)
}

export async function encodeScreenshot(
  canvas: OffscreenCanvas,
  limit = screenshotLimit,
  qualities: readonly number[] = screenshotQualities,
): Promise<string | null> {
  for (const quality of qualities) {
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality })
    const data = base64(new Uint8Array(await blob.arrayBuffer()))
    if (data.length <= limit) return data
  }
  return null
}

export async function whiteCanvas(
  image: CanvasImageSource,
  width: number,
  height: number,
  settleFonts = true,
): Promise<OffscreenCanvas | null> {
  const canvas = new OffscreenCanvas(width, height)
  const context = canvas.getContext("2d")
  if (context === null) return null
  context.fillStyle = "white"
  context.fillRect(0, 0, width, height)
  context.drawImage(image, 0, 0, width, height)
  if (settleFonts) {
    context.getImageData(0, 0, 1, 1)
    await paintFrame()
    context.fillRect(0, 0, width, height)
    context.drawImage(image, 0, 0, width, height)
  }
  return canvas
}
