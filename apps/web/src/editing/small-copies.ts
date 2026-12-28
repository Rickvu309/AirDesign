import * as doom from "@airdesign/doom"
import { photoViewPath } from "@airdesign/catalog"

const copyBytesMost = 500_000
const copiesWait = 10_000
const readsAtOnce = 4
const copiesAtOnce = 4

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
  const asked = new Map<string, Promise<void>>()
  const spent: { readonly url: string; readonly sharp: HTMLImageElement }[] = []
  const queue: (() => void)[] = []
  let reading = 0
  let place = 0
  const turn = () =>
    new Promise<void>((go) => {
      if (place === 0) queueMicrotask(() => (place = 0))
      queue.splice(place, 0, go)
      place += 1
    })
  const inTurn = async (asset: string) => {
    if (reading === copiesAtOnce) await turn()
    else reading += 1
    try {
      return away.has(asset) ? await read(asset) : undefined
    } finally {
      const next = queue.shift()
      place = Math.max(0, place - 1)
      if (next === undefined) reading -= 1
      else next()
    }
  }
  const load = async (asset: string) => {
    const bytes = await inTurn(asset)
    if (bytes === undefined || !away.has(asset) || doom.shownRaster(bytes) === null) return
    const url = shown(bytes)
    if (url === null) return
    urls.set(asset, url)
    changed()
  }
  const ask = (asset: string): Promise<void> => {
    const asking = asked.get(asset) ?? load(asset)
    asked.set(asset, asking)
    return asking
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
    urlOf(asset: string, whole: string | undefined): string | undefined {
      if (whole === undefined && away.has(asset)) void ask(asset)
      return urls.get(asset) ?? whole
    },
    again(assets: Iterable<string>) {
      for (const asset of assets) if (!urls.has(asset)) asked.delete(asset)
    },
    whole(asset: string, url: string) {
      away.delete(asset)
      const small = urls.get(asset)
      if (small === undefined) return
      const sharp = new Image()
      const swap = () => {
        if (!urls.delete(asset)) return
        spent.push({ url: small, sharp })
        changed()
      }
      sharp.src = url
      sharp.decode().then(swap, swap)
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
