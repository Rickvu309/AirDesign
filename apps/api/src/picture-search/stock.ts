import type { PinnedNet } from "../platform/pinned-net.js"
import { bareWords } from "./bare.js"
import { altOf, askJson, field, type Found, nameOf, onHost, type PictureSource, searchNet, side } from "./source.js"

const longestSide = 2400
const previewWidth = "400"
export const stockHost = "images.pexels.com"
const pageHost = "www.pexels.com"

function sized(original: URL, by: Readonly<Record<string, string>>): string {
  const url = new URL(`${original.origin}${original.pathname}`)
  for (const [name, value] of Object.entries({ auto: "compress", cs: "tinysrgb", ...by }))
    url.searchParams.set(name, value)
  return url.href
}

function photoOf(raw: unknown): Found | undefined {
  const original = onHost(field(field(raw, "src"), "original"), stockHost)
  const page = onHost(field(raw, "url"), pageHost)
  const width = side(field(raw, "width"))
  const height = side(field(raw, "height"))
  const name = nameOf(field(raw, "photographer"))
  const alt = altOf(field(raw, "alt"))
  if (original === undefined || page === undefined || width === undefined || height === undefined || name === "")
    return undefined
  if (bareWords(alt) !== undefined) return undefined
  const scale = Math.min(1, longestSide / Math.max(width, height))
  const shown = { width: Math.round(width * scale), height: Math.round(height * scale) }
  const wide = width >= height
  return {
    image: sized(original, scale < 1 ? { [wide ? "w" : "h"]: String(wide ? shown.width : shown.height) } : {}),
    preview: sized(original, { w: previewWidth }),
    ...shown,
    alt,
    credit: `Photo by ${name} on Pexels`,
    licence: "Pexels licence",
    page: `${page.origin}${page.pathname}`,
  }
}

export const stockPhotos =
  (key: string, net: PinnedNet = searchNet): PictureSource =>
  async ({ query, orientation, count }, over) => {
    const asked = new URLSearchParams({ query, per_page: String(count) })
    if (orientation !== undefined) asked.set("orientation", orientation)
    const answer = await askJson(net, `https://api.pexels.com/v1/search?${asked}`, over, { authorization: key })
    if (!answer.ok) return answer
    const listed = field(answer.json, "photos")
    if (!Array.isArray(listed)) return { ok: false, refusal: "server" }
    return { ok: true, photos: listed.flatMap((raw) => photoOf(raw) ?? []) }
  }
