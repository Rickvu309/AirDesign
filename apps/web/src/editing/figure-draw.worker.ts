import { drawingAt, keepStoredMesh } from "@airdesign/taste"
import { loadBlocks } from "@airdesign/taste/browser"
import type { DrawAsk } from "./figure-draws"

const transferOf = (drawn: unknown): Transferable[] => {
  const pixels: unknown = Object(Object(drawn).bitmap).pixels
  return pixels instanceof Uint8ClampedArray ? [pixels.buffer] : []
}

async function answer({ id, origin, quality }: DrawAsk) {
  try {
    await loadBlocks([origin.block])
    const drawn = drawingAt(origin, quality)
    globalThis.postMessage({ id, drawn }, { transfer: transferOf(drawn) })
  } catch {
    globalThis.postMessage({ id, drawn: undefined })
  }
}

void loadBlocks(["figure"]).catch(() => undefined)

type Meshes = { readonly meshes: readonly (readonly [string, Uint8Array])[] }

globalThis.addEventListener("message", (event: MessageEvent<DrawAsk | Meshes>) => {
  if ("meshes" in event.data) for (const [sha256, bytes] of event.data.meshes) keepStoredMesh(sha256, bytes)
  else void answer(event.data)
})
