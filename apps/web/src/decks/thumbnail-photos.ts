import { mediaViewPath, photoSizeFor, photoViewPath } from "@airdesign/catalog"
import type { Thumbnail } from "@/decks/thumbnail-paint"

const photoStretch = 1.05

const storedPicture = /^[0-9a-f]{64}$/

type Extent = { readonly w: number; readonly h: number }

export type AssetUrl = (asset: string, shown?: Extent) => string | undefined

const rooms = [600, 854, 1600]
const roomShape = 9 / 16

export function photoRoom(width: number, height: number, density: number): number | undefined {
  const sharp = Math.min(density, 2) / photoStretch
  return rooms.find((room) => width * sharp <= room && height * sharp <= room * roomShape)
}

export function photoAddresses(deck: string, slide: Extent, room: number | undefined) {
  const photos = new Map<string, string>()
  const scale = room === undefined ? undefined : Math.min(room / slide.w, (room * roomShape) / slide.h) / photoStretch
  const assetUrl: AssetUrl = (asset, shown) => {
    if (!storedPicture.test(asset)) return undefined
    const whole = mediaViewPath(deck, asset)
    const size = scale === undefined || shown === undefined ? undefined : photoSizeFor(shown.w * scale, shown.h * scale)
    if (size === undefined) return whole
    const sized = photoViewPath(deck, asset, size)
    photos.set(sized, whole)
    return sized
  }
  return { photos, assetUrl }
}

const inMarkup = (address: string) => address.replaceAll("&", "&amp;")

export function mendPhotos(thumbnail: Thumbnail, mended: (thumbnail: Thumbnail) => void): () => void {
  const stop = new AbortController()
  let shown = thumbnail
  const swap = (from: string, to: string) => {
    shown = { ...shown, markup: shown.markup.replaceAll(inMarkup(from), inMarkup(to)) }
    mended(shown)
  }
  const watch = (address: string, whole: string) => {
    const probe = new Image()
    const again = () => {
      const next = `${address}#again`
      swap(address, next)
      watch(next, whole)
    }
    const missed = () => {
      if (navigator.onLine) swap(address, whole)
      else window.addEventListener("online", again, { once: true, signal: stop.signal })
    }
    probe.addEventListener("error", missed, { signal: stop.signal })
    probe.src = address
  }
  for (const [sized, whole] of thumbnail.photos ?? []) watch(sized, whole)
  return () => stop.abort()
}
