import * as doom from "@airdesign/doom"
import { readMedia } from "@airdesign/live"
import { useCallback, useEffect, useMemo, useRef, useState } from "react"

const sha = /^[0-9a-f]{64}$/

export function assetsIn(view: doom.Doom): readonly string[] {
  const found = new Set<string>()
  for (const node of view.nodes.values()) {
    const fills = (node as { readonly fills?: readonly doom.Paint[] }).fills ?? []
    for (const paint of fills) if (paint.kind === "image" && sha.test(paint.asset)) found.add(paint.asset)
  }
  return [...found]
}

export type AssetSource = {
  readonly read: typeof readMedia
  readonly url: (bytes: Uint8Array, type: string) => string
}

export const deviceAssets: AssetSource = {
  read: readMedia,
  url: (bytes, type) => URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type })),
}

function shownUrl(source: AssetSource, bytes: Uint8Array): string | null {
  const shown = doom.cleanedMedia(bytes)
  return shown === null ? null : source.url(shown.bytes, shown.type)
}

export const mediaUrl = (bytes: Uint8Array): string | null => shownUrl(deviceAssets, bytes)

const missingRetry = 30_000

export type AssetUrls = {
  readonly assetUrl: (asset: string) => string | undefined
  readonly keepUrl: (asset: string, bytes: Uint8Array) => void
}

export function useAssetUrls(deck: string, view: doom.Doom, source = deviceAssets): AssetUrls {
  const urls = useRef(new Map<string, string>())
  const asked = useRef(new Set<string>())
  const missing = useRef(new Set<string>())
  const [version, setVersion] = useState(0)
  const [retries, setRetries] = useState(0)

  const keepUrl = useCallback(
    (asset: string, bytes: Uint8Array) => {
      if (urls.current.has(asset)) return
      const url = shownUrl(source, bytes)
      if (url === null) return
      urls.current.set(asset, url)
      setVersion((was) => was + 1)
    },
    [source],
  )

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
      missing.current.clear()
      setRetries((was) => was + 1)
    }
    const timer = setInterval(again, missingRetry)
    window.addEventListener("online", again)
    return () => {
      clearInterval(timer)
      window.removeEventListener("online", again)
    }
  }, [])

  useEffect(() => {
    const wanted = assetsIn(view).filter((asset) => !asked.current.has(asset))
    if (wanted.length === 0) return
    for (const asset of wanted) asked.current.add(asset)
    void source.read(deck, wanted, keepUrl).then((found) => {
      for (const [asset, bytes] of found) keepUrl(asset, bytes)
      for (const asset of wanted) if (!found.has(asset)) missing.current.add(asset)
    })
  }, [deck, view, source, keepUrl, retries])

  const assetUrl = useMemo(() => (asset: string) => urls.current.get(asset), [version])
  return { assetUrl, keepUrl }
}
