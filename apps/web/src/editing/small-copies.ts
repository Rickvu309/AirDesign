import * as doom from "@airdesign/doom"
import { photoViewPath } from "@airdesign/catalog"
import { newestFirst } from "./newest-first"

const copyBytesMost = 500_000
const copiesWait = 10_000
const readsAtOnce = 4
const copiesAtOnce = 4
const drawnSide = 512
const stretch = 1.05

export const sharpSide = drawnSide * stretch

export async function smallCopy(deck: string, asset: string): Promise<Uint8Array | undefined> {
  try {
    const answer = await fetch(photoViewPath(deck, asset, "card"), { credentials: "same-origin" })
    if (answer.ok && Number(answer.headers.get("content-length") ?? Infinity) <= copyBytesMost)
      return new Uint8Array(await answer.arrayBuffer())
    await answer.body?.cancel()
  } catch {
    return undefined
  }
  return undefined
}

export function smallCopies(
  read: (asset: string) => Promise<Uint8Array | undefined>,
  shown: (bytes: Uint8Array) => string | null,
  changed: () => void,
) {
  const away = new Set<string>()
  const urls = new Map<string, string>()
  const sizes = new Map<string, { readonly width: number; readonly height: number }>()
  const none = new Set<string>()
  const drawings = new Set<string>()
  const sharp = new Set<string>()
  const decoding = new Set<string>()
  const asked = new Map<string, Promise<void>>()
  const spent: { readonly url: string; readonly sharp: HTMLImageElement }[] = []
  const inTurn = newestFirst(copiesAtOnce)
  const made = (asset: string, bytes: Uint8Array | undefined): boolean => {
    if (bytes === undefined || !away.has(asset) || doom.shownRaster(bytes) === null) return false
    const url = shown(bytes)
    if (url === null) return false
    urls.set(asset, url)
    sizes.set(asset, doom.mediaSize(bytes) ?? { width: 0, height: 0 })
    return true
  }
  const load = async (asset: string) => {
    if (made(asset, await inTurn(async () => (away.has(asset) ? read(asset) : undefined)))) return changed()
    none.add(asset)
    if (drawings.has(asset)) changed()
  }
  const ask = (asset: string): Promise<void> => {
    const asking = asked.get(asset) ?? load(asset)
    asked.set(asset, asking)
    return asking
  }
  const decode = (asset: string, url: string, decoded: () => void) => {
    const picture = new Image()
    picture.src = url
    const swap = () => {
      if (urls.has(asset)) decoded()
    }
    picture.decode().then(swap, swap)
    return picture
  }
  const sharpen = (asset: string, url: string) => {
    if (!drawings.has(asset) || !urls.has(asset) || decoding.has(asset)) return
    decoding.add(asset)
    decode(asset, url, () => {
      sharp.add(asset)
      changed()
    })
  }
  return {
    async first(assets: readonly string[]) {
      for (const asset of assets) away.add(asset)
      await Promise.race([Promise.all(assets.map(ask)), new Promise((done) => setTimeout(done, copiesWait))])
    },
    rest(assets: readonly string[]) {
      for (const asset of assets) away.add(asset)
      changed()
    },
    drawing(asset: string) {
      drawings.add(asset)
      away.add(asset)
      changed()
    },
    fills(asset: string, { w, h }: { readonly w: number; readonly h: number }): boolean {
      if (none.has(asset)) return false
      const { width, height } = sizes.get(asset) ?? { width: drawnSide, height: drawnSide }
      return w <= width * stretch + 1 && h <= height * stretch + 1
    },
    sharpen,
    thumbOf(asset: string, whole: string | undefined): string | undefined {
      if (away.has(asset)) void ask(asset)
      return urls.get(asset) ?? whole
    },
    urlOf(asset: string, whole: string | undefined): string | undefined {
      if (whole === undefined && away.has(asset)) void ask(asset)
      if (whole !== undefined) sharpen(asset, whole)
      return whole !== undefined && sharp.has(asset) ? whole : (urls.get(asset) ?? whole)
    },
    again(assets: Iterable<string>) {
      for (const asset of assets)
        if (!urls.has(asset)) {
          asked.delete(asset)
          none.delete(asset)
        }
    },
    whole(asset: string, url: string) {
      if (drawings.has(asset)) return changed()
      away.delete(asset)
      const small = urls.get(asset)
      if (small === undefined) return
      const picture = decode(asset, url, () => {
        urls.delete(asset)
        spent.push({ url: small, sharp: picture })
        changed()
      })
    },
    swapped() {
      for (const { url } of spent.splice(0)) URL.revokeObjectURL(url)
    },
    close() {
      away.clear()
      for (const url of urls.values()) URL.revokeObjectURL(url)
      urls.clear()
    },
  }
}

export async function readNearFirst(
  assets: readonly string[],
  near: () => ReadonlySet<string>,
  read: (asset: string) => Promise<void>,
  copied: Promise<void>,
): Promise<void> {
  const waiting = [...assets]
  const lane = async (at: number) => {
    if (at > 0) await copied
    while (waiting.length > 0) {
      const shown = near()
      const next = waiting.findIndex((asset) => shown.has(asset))
      await read(waiting.splice(Math.max(0, next), 1)[0]!)
    }
  }
  await Promise.all(Array.from({ length: readsAtOnce }, (_, at) => lane(at)))
}
