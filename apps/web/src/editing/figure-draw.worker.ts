import { drawingAt } from "@airdesign/taste"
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

globalThis.addEventListener("message", (event: MessageEvent<DrawAsk>) => void answer(event.data))
