import { logoCorpus } from "@airdesign/doom/testing"
import { expect, it } from "vitest"
import { mediaUrl } from "./use-asset-urls"

type Buffers = { resolveObjectURL(url: string): Blob | undefined }

it("names each picture's type on the address the canvas and the design panel paint it from", async () => {
  const bufferName = "node:buffer"
  const { resolveObjectURL } = (await import(bufferName)) as Buffers
  const corpus = await logoCorpus()
  const typeOf = (name: string) => {
    const url = mediaUrl(corpus.find((file) => file.name === name)!.bytes)
    const type = resolveObjectURL(url)?.type
    URL.revokeObjectURL(url)
    return type
  }
  expect(typeOf("svg-gradient-art.svg")).toBe("image/svg+xml")
  expect(typeOf("webp-vp8.webp")).toBe("image/webp")
  expect(typeOf("png-mark-1x1.png")).toBe("image/png")
  expect(typeOf("hostile-entity-art.svg")).toBe("application/octet-stream")
})
