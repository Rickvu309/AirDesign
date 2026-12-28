import { newestFirst } from "./newest-first"

const viewsAtOnce = 4
const stalledAfter = 120_000

export function drawingViews(
  read: (asset: string) => Promise<Uint8Array | undefined>,
  landed: (asset: string, bytes: Uint8Array) => void,
  lost: (asset: string) => void,
) {
  const found = new Set<string>()
  const failed = new Set<string>()
  const asked = new Map<string, Promise<void>>()
  const inTurn = newestFirst(viewsAtOnce)
  const load = async (asset: string) => {
    const bytes = await inTurn(() => read(asset))
    if (bytes !== undefined) {
      failed.delete(asset)
      landed(asset, bytes)
      return
    }
    failed.add(asset)
    asked.delete(asset)
    lost(asset)
  }
  const ask = (asset: string): Promise<void> => {
    const asking = asked.get(asset) ?? load(asset)
    asked.set(asset, asking)
    return asking
  }
  return {
    any: () => found.size > 0,
    has: (asset: string) => found.has(asset),
    found(asset: string) {
      found.add(asset)
      failed.delete(asset)
    },
    want(asset: string) {
      if (found.has(asset) && !failed.has(asset)) void ask(asset)
    },
    idle: () => Promise.all(asked.values()),
    all: (assets: readonly string[]) =>
      new Promise<boolean>((done) => {
        let left = assets.length
        let late = setTimeout(done, stalledAfter, false)
        const settled = () => {
          clearTimeout(late)
          left -= 1
          if (left === 0) done(assets.every((asset) => !failed.has(asset)))
          else late = setTimeout(done, stalledAfter, false)
        }
        for (const asset of assets) void ask(asset).then(settled)
      }),
  }
}
