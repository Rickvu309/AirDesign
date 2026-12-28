import * as doom from "@airdesign/doom"
import { mediaViewPath } from "@airdesign/catalog"
import { heldMedia, ownMedia, readMedia } from "@airdesign/live"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import { type DrawingLead, drawingViews } from "./drawing-views"
import { readNearFirst, sharpSide, smallCopies, smallCopy } from "./small-copies"

const sha = /^[0-9a-f]{64}$/

export function assetsIn(view: doom.Doom): readonly string[] {
  const found = new Set<string>()
  for (const node of view.nodes.values()) {
    const fills = (node as { readonly fills?: readonly doom.Paint[] }).fills ?? []
    for (const paint of fills) if (paint.kind === "image" && sha.test(paint.asset)) found.add(paint.asset)
  }
  return [...found]
}

export function assetsShown(
  view: doom.Doom,
  from: doom.Node | undefined = doom.deckNode(view),
  found = new Set<string>(),
): ReadonlySet<string> {
  if (from === undefined || doom.propOf(from, "hidden") === true) return found
  for (const paint of doom.propOf(from, "fills") ?? [])
    if (paint.kind === "image" && paint.visible !== false && sha.test(paint.asset)) found.add(paint.asset)
  for (const child of doom.childrenOf(view, from.id)) assetsShown(view, child, found)
  return found
}

export type AssetSource = {
  readonly read: typeof readViews
  readonly url: (bytes: Uint8Array, type: string) => string
}

const svg = "image/svg+xml"

async function serverView(deck: string, sha256: string, signal?: AbortSignal): Promise<Uint8Array | undefined> {
  try {
    const answer = await fetch(mediaViewPath(deck, sha256), { credentials: "same-origin", signal: signal ?? null })
    return answer.ok ? new Uint8Array(await answer.arrayBuffer()) : undefined
  } catch {
    return undefined
  }
}

export const readViews = async (
  deck: string,
  hashes: readonly string[],
  arrived: (sha256: string, bytes: Uint8Array) => void = () => {},
  drawing?: (sha256: string) => void,
): Promise<ReadonlyMap<string, Uint8Array>> => {
  const own = await ownMedia(deck)
  const views: Promise<void>[] = []
  const shown = new Map<string, Uint8Array>()
  const show = (sha256: string, bytes: Uint8Array) => {
    shown.set(sha256, bytes)
    arrived(sha256, bytes)
  }
  await readMedia(deck, hashes, (sha256, bytes) => {
    if (doom.mediaTypeOf(bytes) !== svg || own.has(sha256)) show(sha256, bytes)
    else if (drawing !== undefined) drawing(sha256)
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
}

function shownUrl(source: AssetSource, bytes: Uint8Array): string | null {
  if (doom.mediaTypeOf(bytes) === svg) return source.url(bytes, svg)
  const shown = doom.shownRaster(bytes)
  return shown === null ? null : source.url(shown.bytes, shown.type)
}

export const mediaUrl = (bytes: Uint8Array): string | null => shownUrl(deviceAssets, bytes)

const missingRetry = 30_000
const zoomSteps = 4

const drawn = new Map<string, Uint8Array>()
const drawnKept = 8

export function shareDrawn(asset: string, bytes: Uint8Array): void {
  if (drawn.size >= drawnKept) drawn.delete(drawn.keys().next().value!)
  drawn.set(asset, bytes)
}

type Extent = { readonly w: number; readonly h: number }

type AssetUrl = (asset: string, shown?: Extent) => string | undefined

type ThumbAt = (width: number, slide: Extent) => AssetUrl

export type AssetUrls = {
  readonly assetUrl: (asset: string) => string | undefined
  readonly keepUrl: (asset: string, bytes: Uint8Array) => void
  readonly paintUrl: AssetUrl
  readonly thumbAt: ThumbAt
  readonly landed: (asset: string) => boolean
  readonly load: (assets: readonly string[], stop?: AbortSignal) => Promise<boolean> | undefined
  readonly lead: (lead: DrawingLead) => void
}

type Read = (assets: readonly string[]) => Promise<void>

type ReadFirst = {
  readonly read: (
    view: doom.Doom,
    wanted: readonly string[],
    known: (asset: string) => boolean,
    read: Read,
  ) => Promise<void>
  readonly drawing: (asset: string) => void
  readonly whole: (asset: string, url: string) => void
  readonly again: (assets: Iterable<string>) => void
}

export function useAssetUrls(
  deck: string,
  view: doom.Doom,
  source = deviceAssets,
  first?: ReadFirst,
): Pick<AssetUrls, "assetUrl" | "keepUrl"> & { readonly loseUrl: (asset: string) => void } {
  const urls = useRef(new Map<string, string>())
  const asked = useRef(new Set<string>())
  const missing = useRef(new Set<string>())
  const shown = useRef<ReadonlySet<string>>(new Set())
  const [version, setVersion] = useState(0)
  const [retries, setRetries] = useState(0)

  const keepUrl = useCallback(
    (asset: string, bytes: Uint8Array) => {
      if (urls.current.has(asset)) return
      const url = shownUrl(source, bytes)
      if (url === null) return
      urls.current.set(asset, url)
      first?.whole(asset, url)
      setVersion((was) => was + 1)
    },
    [source, first],
  )
  const loseUrl = useCallback((asset: string) => void missing.current.add(asset), [])

  useEffect(() => {
    const kept = urls.current
    return () => {
      for (const url of kept.values()) URL.revokeObjectURL(url)
      kept.clear()
    }
  }, [])

  useEffect(() => {
    const again = () => {
      if (missing.current.size === 0) return
      for (const asset of missing.current) asked.current.delete(asset)
      first?.again(missing.current)
      missing.current.clear()
      setRetries((was) => was + 1)
    }
    const timer = setInterval(again, missingRetry)
    window.addEventListener("online", again)
    return () => {
      clearInterval(timer)
      window.removeEventListener("online", again)
    }
  }, [first])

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
    const drawing =
      first === undefined
        ? undefined
        : (asset: string) => {
            found.add(asset)
            first.drawing(asset)
          }
    const read: Read = async (assets) => {
      for (const [asset, bytes] of await source.read(deck, assets, keepUrl, drawing)) {
        keepUrl(asset, bytes)
        found.add(asset)
      }
    }
    void (first?.read(view, wanted, (asset) => urls.current.has(asset), read) ?? read(wanted)).then(() => {
      for (const asset of wanted) if (!found.has(asset)) missing.current.add(asset)
    })
  }, [deck, view, source, keepUrl, retries, first])

  const assetUrl = useMemo(
    () => (asset: string) => {
      const known = urls.current.get(asset)
      const bytes = known === undefined ? drawn.get(asset) : undefined
      const made = bytes === undefined ? null : shownUrl(source, bytes)
      if (made !== null) {
        urls.current.set(asset, made)
        first?.whole(asset, made)
      }
      return made ?? known
    },
    [version, source, first],
  )
  return { assetUrl, keepUrl, loseUrl }
}

function assetsOn(view: doom.Doom, slide: doom.NodeId | undefined): ReadonlySet<string> {
  const node = slide === undefined ? undefined : view.nodes.get(slide)
  return node === undefined ? new Set() : assetsShown(view, node)
}

export type SmallFirstSource = AssetSource & {
  readonly held: typeof heldMedia
  readonly small: typeof smallCopy
  readonly view: typeof serverView
}

const smallFirstAssets: SmallFirstSource = {
  ...deviceAssets,
  held: (deck) => heldMedia(deck),
  small: smallCopy,
  view: serverView,
}

export function useSmallFirstUrls(
  deck: string,
  view: doom.Doom,
  onScreen: doom.NodeId | undefined,
  source = smallFirstAssets,
): AssetUrls {
  const [copied, setCopied] = useState(0)
  const now = useRef({ deck, source, onScreen })
  const [copies] = useState(() =>
    smallCopies(
      (asset) => now.current.source.small(now.current.deck, asset),
      (bytes) => shownUrl(now.current.source, bytes),
      () => setCopied((was) => was + 1),
    ),
  )
  const base = useRef<ReturnType<typeof useAssetUrls>>(undefined)
  const [drawings] = useState(() =>
    drawingViews(
      async (asset, stop) => {
        await copies.first([asset])
        return stop.aborted ? undefined : now.current.source.view(now.current.deck, asset, stop)
      },
      (asset, bytes) => base.current?.keepUrl(asset, bytes),
      (asset) => base.current?.loseUrl(asset),
      (asset) => {
        const url = base.current?.assetUrl(asset)
        if (url !== undefined) copies.sharpen(asset, url)
      },
    ),
  )
  useEffect(() => {
    now.current = { deck, source, onScreen }
  })
  useEffect(() => copies.swapped(), [copies, copied])
  const shut = useRef(false)
  useEffect(() => {
    shut.current = false
    return () => {
      shut.current = true
      drawings.close()
      copies.close()
    }
  }, [copies, drawings])
  const first = useMemo<ReadFirst>(() => {
    let copied = Promise.resolve()
    const restOf = async (assets: readonly string[], known: (asset: string) => boolean) => {
      for (const asset of assets) {
        await drawings.idle()
        if (shut.current) return
        if (drawings.has(asset) && !known(asset)) await copies.first([asset])
      }
      drawings.rest()
    }
    return {
      async read(view, wanted, known, read) {
        const { deck, source, onScreen } = now.current
        const held = onScreen === undefined ? undefined : await source.held(deck)
        const away = held === undefined ? [] : wanted.filter((asset) => !held.has(asset))
        if (away.length === 0) {
          await read(wanted)
          return void restOf(wanted, known)
        }
        const near = () => assetsOn(view, now.current.onScreen)
        const here = read(wanted.filter((asset) => !away.includes(asset)))
        const shown = near()
        const waiting = () => away.filter((asset) => !known(asset))
        copied = copies.first(waiting().filter((asset) => shown.has(asset))).then(() => copies.rest(waiting()))
        await Promise.all([here, readNearFirst(away, near, (asset) => read([asset]), copied)])
        void restOf(wanted, known)
      },
      drawing(asset) {
        drawings.found(asset)
        void copied.then(() => copies.drawing(asset))
      },
      whole: copies.whole,
      again: copies.again,
    }
  }, [copies, drawings])
  const kept = useAssetUrls(deck, view, source, first)
  const { assetUrl: keptUrl, keepUrl } = kept
  useEffect(() => {
    base.current = kept
  })
  const urls = useMemo(() => {
    const assetUrl = (asset: string) => {
      const whole = keptUrl(asset)
      if (whole === undefined) drawings.want(asset)
      return whole
    }
    const paintUrl: AssetUrl = (asset, shown) => {
      const whole = assetUrl(asset)
      return shown === undefined ? whole : copies.urlOf(asset, whole)
    }
    const outgrown: AssetUrl = (asset, shown) => {
      if (keptUrl(asset) === undefined) drawings.want(asset, true)
      return paintUrl(asset, shown)
    }
    const thumbs = new Map<number, AssetUrl>()
    const thumbAt: ThumbAt = (width, slide) => {
      if (!drawings.any()) return paintUrl
      const longest = Math.max(slide.w, slide.h)
      const pixels = (width * longest * Math.min(window.devicePixelRatio, 2)) / slide.w
      const reach = sharpSide * 2 ** (Math.max(0, Math.ceil(Math.log2(pixels / sharpSide) * zoomSteps)) / zoomSteps)
      const scale = reach / longest
      const known = thumbs.get(scale)
      if (known !== undefined) return known
      const thumbUrl: AssetUrl = (asset, shown) => {
        if (shown === undefined || !copies.fills(asset, { w: shown.w * scale, h: shown.h * scale }))
          return outgrown(asset, shown)
        return copies.thumbOf(asset, keptUrl(asset))
      }
      thumbs.set(scale, thumbUrl)
      return thumbUrl
    }
    return {
      assetUrl,
      paintUrl,
      thumbAt,
      landed: (asset: string) => keptUrl(asset) !== undefined || drawings.has(asset),
    }
  }, [keptUrl, copies, copied, drawings])
  const load = useCallback(
    (assets: readonly string[], stop?: AbortSignal) => {
      const waiting = assets.filter((asset) => drawings.has(asset) && keptUrl(asset) === undefined)
      return waiting.length === 0 ? undefined : drawings.all(waiting, stop)
    },
    [drawings, keptUrl],
  )
  return { ...urls, keepUrl, load, lead: drawings.lead }
}
