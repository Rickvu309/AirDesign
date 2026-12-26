import * as doom from "@airdesign/doom"
import { mediaViewPath } from "@airdesign/catalog"
import { heldMedia, ownMedia, readMedia } from "@airdesign/live"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { readNearFirst, smallCopies, smallCopy } from "./small-copies"

const sha = /^[0-9a-f]{64}$/

export function assetsIn(view: doom.Doom): readonly string[] {
  const found = new Set<string>()
  for (const node of view.nodes.values()) {
    const fills = (node as { readonly fills?: readonly doom.Paint[] }).fills ?? []
    for (const paint of fills) if (paint.kind === "image" && sha.test(paint.asset)) found.add(paint.asset)
  }
  return [...found]
}

export function assetsShown(view: doom.Doom, slide?: doom.NodeId): ReadonlySet<string> {
  const found = new Set<string>()
  const waiting: (doom.Node | undefined)[] = [slide === undefined ? doom.deckNode(view) : view.nodes.get(slide)]
  for (let node = waiting.pop(); node !== undefined; node = waiting.pop()) {
    if (doom.propOf(node, "hidden") === true) continue
    for (const paint of doom.propOf(node, "fills") ?? [])
      if (paint.kind === "image" && paint.visible !== false && sha.test(paint.asset)) found.add(paint.asset)
    waiting.push(...doom.childrenOf(view, node.id))
  }
  return found
}

function assetsOn(view: doom.Doom, slide: doom.NodeId | undefined): ReadonlySet<string> {
  return slide === undefined ? new Set() : assetsShown(view, slide)
}

export type AssetSource = {
  readonly read: typeof readMedia
  readonly url: (bytes: Uint8Array, type: string) => string
  readonly held?: typeof heldMedia
  readonly small?: typeof smallCopy
}

const svg = "image/svg+xml"

async function serverView(deck: string, sha256: string): Promise<Uint8Array | undefined> {
  try {
    const answer = await fetch(mediaViewPath(deck, sha256), { credentials: "same-origin" })
    return answer.ok ? new Uint8Array(await answer.arrayBuffer()) : undefined
  } catch {
    return undefined
  }
}

export const readViews: typeof readMedia = async (deck, hashes, arrived = () => {}) => {
  const own = await ownMedia(deck)
  const views: Promise<void>[] = []
  const shown = new Map<string, Uint8Array>()
  const show = (sha256: string, bytes: Uint8Array) => {
    shown.set(sha256, bytes)
    arrived(sha256, bytes)
  }
  await readMedia(deck, hashes, (sha256, bytes) => {
    if (doom.mediaTypeOf(bytes) !== svg || own.has(sha256)) show(sha256, bytes)
    else
      views.push(
        serverView(deck, sha256).then((view) => {
          if (view !== undefined) show(sha256, view)
        }),
      )
  })
  await Promise.all(views)
  return new Map(hashes.flatMap((sha256) => (shown.has(sha256) ? [[sha256, shown.get(sha256)!] as const] : [])))
}

const deviceAssets: AssetSource = {
  read: readViews,
  url: (bytes, type) => URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type })),
  held: (deck) => heldMedia(deck),
  small: smallCopy,
}

function shownUrl(source: AssetSource, bytes: Uint8Array): string | null {
  if (doom.mediaTypeOf(bytes) === svg) return source.url(bytes, svg)
  const shown = doom.shownRaster(bytes)
  return shown === null ? null : source.url(shown.bytes, shown.type)
}

export const mediaUrl = (bytes: Uint8Array): string | null => shownUrl(deviceAssets, bytes)

const missingRetry = 30_000

const drawn = new Map<string, Uint8Array>()
const drawnKept = 8

export function shareDrawn(asset: string, bytes: Uint8Array): void {
  if (drawn.size >= drawnKept) drawn.delete(drawn.keys().next().value!)
  drawn.set(asset, bytes)
}

export type AssetUrls = {
  readonly assetUrl: (asset: string) => string | undefined
  readonly keepUrl: (asset: string, bytes: Uint8Array) => void
  readonly paintUrl: (asset: string, shown?: Extent) => string | undefined
}

type Extent = { readonly w: number; readonly h: number }

export function useAssetUrls(deck: string, view: doom.Doom, source = deviceAssets, onScreen?: doom.NodeId): AssetUrls {
  const urls = useRef(new Map<string, string>())
  const asked = useRef(new Set<string>())
  const missing = useRef(new Set<string>())
  const shown = useRef<ReadonlySet<string>>(new Set())
  const [version, setVersion] = useState(0)
  const [retries, setRetries] = useState(0)
  const [copied, setCopied] = useState(0)
  const now = useRef({ deck, source, onScreen })
  const [copies] = useState(() =>
    smallCopies(
      async (asset) => now.current.source.small?.(now.current.deck, asset),
      (bytes) => shownUrl(now.current.source, bytes),
      () => setCopied((was) => was + 1),
    ),
  )
  useEffect(() => {
    now.current = { deck, source, onScreen }
  })
  useEffect(() => copies.swapped(), [copies, copied])

  const keepUrl = useCallback(
    (asset: string, bytes: Uint8Array) => {
      if (urls.current.has(asset)) return
      const url = shownUrl(source, bytes)
      if (url === null) return
      urls.current.set(asset, url)
      copies.whole(asset, url)
      setVersion((was) => was + 1)
    },
    [source, copies],
  )

  useEffect(() => {
    const kept = urls.current
    return () => {
      for (const url of kept.values()) URL.revokeObjectURL(url)
      kept.clear()
      copies.close()
    }
  }, [copies])

  useEffect(() => {
    const again = () => {
      if (missing.current.size === 0) return
      for (const asset of missing.current) asked.current.delete(asset)
      copies.again(missing.current)
      missing.current.clear()
      setRetries((was) => was + 1)
    }
    const timer = setInterval(again, missingRetry)
    window.addEventListener("online", again)
    return () => {
      clearInterval(timer)
      window.removeEventListener("online", again)
    }
  }, [copies])

  useEffect(() => {
    const was = shown.current
    shown.current = assetsShown(view)
    for (const asset of missing.current)
      if (shown.current.has(asset) && !was.has(asset)) {
        missing.current.delete(asset)
        asked.current.delete(asset)
      }
    const wanted = assetsIn(view).filter((asset) => !asked.current.has(asset) && !urls.current.has(asset))
    if (wanted.length === 0) return
    for (const asset of wanted) asked.current.add(asset)
    const found = new Set<string>()
    const read = async (assets: readonly string[]) => {
      for (const [asset, bytes] of await source.read(deck, assets, keepUrl)) {
        keepUrl(asset, bytes)
        found.add(asset)
      }
    }
    const readAll = async () => {
      const held = now.current.onScreen === undefined ? undefined : await source.held?.(deck)
      const away = held === undefined ? [] : wanted.filter((asset) => !held.has(asset))
      if (away.length === 0) return read(wanted)
      const near = () => assetsOn(view, now.current.onScreen)
      const here = read(wanted.filter((asset) => !away.includes(asset)))
      const shown = near()
      const waiting = () => away.filter((asset) => !urls.current.has(asset))
      const copied = copies.first(waiting().filter((asset) => shown.has(asset))).then(() => copies.rest(waiting()))
      await Promise.all([here, readNearFirst(away, near, (asset) => read([asset]), copied)])
    }
    void readAll().then(() => {
      for (const asset of wanted) if (!found.has(asset)) missing.current.add(asset)
    })
  }, [deck, view, source, keepUrl, retries, copies])

  const assetUrl = useMemo(
    () => (asset: string) => {
      const known = urls.current.get(asset)
      const bytes = known === undefined ? drawn.get(asset) : undefined
      const made = bytes === undefined ? null : shownUrl(source, bytes)
      if (made !== null) {
        urls.current.set(asset, made)
        copies.whole(asset, made)
      }
      return made ?? known
    },
    [version, source, copies],
  )
  const paintUrl = useMemo(
    () => (asset: string, shown?: Extent) => {
      const whole = assetUrl(asset)
      return shown === undefined ? whole : copies.urlOf(asset, whole)
    },
    [assetUrl, copies, copied],
  )
  return { assetUrl, keepUrl, paintUrl }
}
