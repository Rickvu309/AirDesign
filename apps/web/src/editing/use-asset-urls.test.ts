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
    if (url === null) return null
    const type = resolveObjectURL(url)?.type
    URL.revokeObjectURL(url)
    return type
  }
  expect(typeOf("svg-gradient-art.svg")).toBe("image/svg+xml")
  expect(typeOf("webp-vp8.webp")).toBe("image/webp")
  expect(typeOf("png-mark-1x1.png")).toBe("image/png")
  expect(typeOf("jpeg-white-box.jpg")).toBe("image/jpeg")
})

it("cleans an SVG stored raw before it paints, and never paints one that cannot be cleaned", async () => {
  const bufferName = "node:buffer"
  const { resolveObjectURL } = (await import(bufferName)) as Buffers
  const corpus = await logoCorpus()
  const shown = async (name: string) => {
    const url = mediaUrl(corpus.find((file) => file.name === name)!.bytes)
    if (url === null) return null
    const text = await resolveObjectURL(url)?.text()
    URL.revokeObjectURL(url)
    return text
  }
  for (const name of ["hostile-script-art.svg", "hostile-onload-art.svg", "hostile-foreign-object-art.svg"]) {
    const text = await shown(name)
    expect(text).toContain("<svg")
    expect(text).not.toMatch(/<script|onload|foreignObject/i)
  }
  expect(await shown("hostile-entity-art.svg")).toBeNull()
})
