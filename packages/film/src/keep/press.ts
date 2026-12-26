import type { Quality } from "./pieces.js"
import type { Head, Pressed } from "./store.js"
import type { Picture } from "./yuv.js"

const bytesOf = (from: AllowSharedBufferSource): number[] =>
  ArrayBuffer.isView(from)
    ? [...new Uint8Array(from.buffer, from.byteOffset, from.byteLength)]
    : [...new Uint8Array(from)]

export function pressOf({ codec, width, height, bitsPerPixel }: Quality, fps: number) {
  const chunks: Uint8Array<ArrayBuffer>[] = []
  const sizes: number[] = []
  const keys: number[] = []
  const times: number[] = []
  const glances: Uint8Array<ArrayBuffer>[] = []
  let shape: Pick<Head, "codec" | "description" | "colorSpace"> = { codec }
  let failed: DOMException | null = null
  const encoder = new VideoEncoder({
    output(chunk, about) {
      const bytes = new Uint8Array(chunk.byteLength)
      chunk.copyTo(bytes)
      chunks.push(bytes)
      sizes.push(bytes.length)
      keys.push(chunk.type === "key" ? 1 : 0)
      times.push(Math.round((chunk.timestamp * fps) / 1e6))
      const config = about?.decoderConfig
      if (config === undefined) return
      shape = {
        codec: config.codec,
        colorSpace: config.colorSpace,
        description: config.description === undefined ? undefined : bytesOf(config.description),
      }
    },
    error(error) {
      failed = error
    },
  })
  encoder.configure({
    codec,
    width,
    height,
    framerate: fps,
    bitrate: Math.round(width * height * fps * bitsPerPixel),
    bitrateMode: "variable",
    latencyMode: "quality",
    ...(codec.startsWith("avc") && { avc: { format: "avc" as const } }),
  })
  const sound = () => {
    if (failed !== null) throw new Error("the picture could not be compressed", { cause: failed })
  }
  return {
    waiting() {
      sound()
      return encoder.encodeQueueSize
    },
    add({ frame, glance }: Picture, index: number) {
      sound()
      glances.push(glance)
      encoder.encode(frame, { keyFrame: index % fps === 0 })
      frame.close()
    },
    async finish(): Promise<Pressed> {
      sound()
      await encoder.flush()
      sound()
      encoder.close()
      const glanced = glances.reduce((sum, { length }) => sum + length, 0)
      return { head: { ...shape, width, height, sizes, keys, times, glanced }, glances, packets: chunks }
    },
    drop() {
      if (encoder.state !== "closed") encoder.close()
    },
  }
}
