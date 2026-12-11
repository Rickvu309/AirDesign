import { mediaViewPath } from "@airdesign/catalog"
import { afterEach, expect, it, vi } from "vitest"

const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg" width="1" height="1"/>')
const png = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1,
])
const drawn = new Uint8Array([...png, 1])
const stored: Readonly<Record<string, Uint8Array>> = { theirs: svg, mine: svg, photo: png }

vi.mock("@airdesign/live", () => ({
  ownMedia: async () => new Set(["mine"]),
  readMedia: async (_deck: string, hashes: readonly string[], arrived: (sha256: string, bytes: Uint8Array) => void) => {
    for (const sha256 of hashes) arrived(sha256, stored[sha256]!)
    return new Map(hashes.map((sha256) => [sha256, stored[sha256]!]))
  },
}))

afterEach(() => {
  vi.unstubAllGlobals()
})

it("paints an SVG another person or agent added only from the server's drawing of it, and this tab's own as it is", async () => {
  const asked: string[] = []
  vi.stubGlobal("fetch", async (url: string) => {
    asked.push(url)
    return new Response(drawn)
  })
  const { readViews } = await import("./use-asset-urls")
  const arrived: string[] = []
  const views = await readViews("deck", ["theirs", "mine", "photo"], (sha256) => arrived.push(sha256))
  expect(views.get("theirs")).toEqual(drawn)
  expect(views.get("mine")).toEqual(svg)
  expect(views.get("photo")).toEqual(png)
  expect(asked).toEqual([mediaViewPath("deck", "theirs")])
  expect(arrived.sort()).toEqual(["mine", "photo", "theirs"])
})

it("paints the stored SVG cleaned while the server is a release behind and has no drawing route yet", async () => {
  vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }))
  const { acceptedMedia } = await import("@airdesign/doom")
  const { readViews } = await import("./use-asset-urls")
  const views = await readViews("deck", ["theirs"])
  const cleaned = acceptedMedia(svg)
  expect(typeof cleaned === "string" ? cleaned : cleaned.bytes).toEqual(views.get("theirs"))
})

it("never paints the stored SVG when the server refuses to draw it", async () => {
  vi.stubGlobal("fetch", async () => new Response(null, { status: 404, headers: { "cache-control": "no-store" } }))
  const { readViews } = await import("./use-asset-urls")
  const views = await readViews("deck", ["theirs"])
  expect(views.has("theirs")).toBe(false)
})
