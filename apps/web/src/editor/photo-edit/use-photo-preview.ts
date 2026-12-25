import type { StoredPicture } from "@airdesign/catalog"
import type * as doom from "@airdesign/doom"
import { useEffect, useLayoutEffect, useMemo, useState } from "react"
import { lightMost, withLight, withTurn } from "./photo-changes"
import type { PhotoDesk, PhotoKnown } from "./photo-desk"
import type { PhotoClient } from "./photo-host"
import type { PhotoOn } from "./photo-on"
import { sheetWrites } from "./photo-passage"
import { turnedGrowth } from "./photo-shape"
import { photoShown } from "./photo-shown"

type Natural = { readonly width: number; readonly height: number }
type On = { readonly client: PhotoClient; readonly photo: PhotoOn | undefined; readonly desk: PhotoDesk }

const noWrites: readonly doom.Write[] = []

function useHeldWrites(client: PhotoClient, writes: readonly doom.Write[]) {
  useLayoutEffect(() => {
    if (writes.length === 0) return
    photoShown(client).set({ held: writes })
    return () => photoShown(client).set({ held: noWrites })
  }, [client, writes])
}

export function useNatural(url: string | undefined): Natural | null {
  const [found, setFound] = useState<{ readonly url: string; readonly natural: Natural } | null>(null)
  useEffect(() => {
    if (url === undefined) return
    let current = true
    const image = new Image()
    image.onload = () => {
      if (current && image.naturalWidth > 0)
        setFound({ url, natural: { width: image.naturalWidth, height: image.naturalHeight } })
    }
    image.src = url
    return () => {
      current = false
      image.onload = null
    }
  }, [url])
  return url === undefined ? null : (found?.natural ?? null)
}

export function useComparing({
  client,
  view,
  photo,
  original,
  shadow,
  load,
}: {
  readonly client: PhotoClient
  readonly view: doom.Doom
  readonly photo: PhotoOn | undefined
  readonly original: StoredPicture | undefined
  readonly shadow: doom.NodeId | undefined
  readonly load: (asset: StoredPicture) => Promise<void>
}) {
  const [asked, setComparing] = useState(false)
  const [loaded, setLoaded] = useState<StoredPicture | null>(null)
  useEffect(() => {
    if (original === undefined || original === photo?.asset) return
    let current = true
    void load(original).then(() => {
      if (current) setLoaded(original)
    })
    return () => {
      current = false
    }
  }, [original, photo?.asset, load])
  const comparing = asked && photo !== undefined && original !== undefined && loaded === original
  const writes = useMemo(
    (): readonly doom.Write[] =>
      comparing
        ? [
            ...sheetWrites(view, photo, [{ asset: original }]),
            ...(shadow === undefined ? [] : [{ node: shadow, prop: "hidden" as const, value: true }]),
          ]
        : noWrites,
    [comparing, view, photo?.node, photo?.asset, original, shadow],
  )
  useHeldWrites(client, writes)
  return { comparing, setComparing }
}

type Bases = { readonly key: string; readonly made: Readonly<Record<number, StoredPicture>> }

export function useLightPreview({
  client,
  photo,
  desk,
  view,
  share,
  warm,
  base,
}: On & {
  readonly view: doom.Doom
  readonly share: number | null
  readonly warm: boolean
  readonly base: PhotoKnown | undefined
}) {
  const [bases, setBases] = useState<Bases | null>(null)
  const asset = photo?.asset
  const key = base === undefined ? "" : JSON.stringify([base.original, withLight(0)(base.recipe)])
  const strong = share !== null && share > 100
  useEffect(() => {
    if (!warm || asset === undefined || key === "") return
    const stop = new AbortController()
    for (const each of strong ? [100, lightMost] : [0, 100])
      void desk.preview(asset, withLight(each), stop.signal).then((made) => {
        if (!stop.signal.aborted && made !== undefined)
          setBases((held) => ({ key, made: { ...(held?.key === key ? held.made : {}), [each]: made } }))
      })
    return () => stop.abort()
  }, [warm, strong, desk, asset, key])
  const made = bases?.key === key ? bases.made : {}
  const [low, high, mix] = strong
    ? [made[100], made[lightMost], ((share ?? 0) - 100) / (lightMost - 100)]
    : [made[0], made[100], (share ?? 0) / 100]
  const writes = useMemo(
    () =>
      share === null || photo === undefined || low === undefined || high === undefined
        ? noWrites
        : sheetWrites(view, photo, [{ asset: low }, ...(mix === 0 ? [] : [{ asset: high, opacity: mix }])]),
    [share, view, photo?.node, photo?.asset, low, high, mix],
  )
  useHeldWrites(client, writes)
}

export function useTurnPreview({
  client,
  photo,
  desk,
  assetUrl,
  degrees,
  open,
}: On & {
  readonly assetUrl: (asset: string) => string | undefined
  readonly degrees: number | null
  readonly open: boolean
}) {
  const [base, setBase] = useState<{ readonly node: doom.NodeId; readonly asset: StoredPicture } | null>(null)
  const { node, asset } = photo ?? {}
  useEffect(() => {
    if (!open || node === undefined || asset === undefined) return
    const stop = new AbortController()
    void desk.preview(asset, withTurn(0), stop.signal).then((made) => {
      if (!stop.signal.aborted && made !== undefined) setBase({ node, asset: made })
    })
    return () => stop.abort()
  }, [open, desk, node, asset])
  const url = open && base !== null && base.node === node ? assetUrl(base.asset) : undefined
  const natural = useNatural(url)
  const shown = useMemo(
    () => (url === undefined || natural === null || node === undefined ? null : { node, url, natural }),
    [url, natural, node],
  )
  useLayoutEffect(() => {
    if (shown === null || degrees === null) return
    photoShown(client).set({ turn: { ...shown, degrees, growth: turnedGrowth(shown.natural, degrees) } })
    return () => photoShown(client).set({ turn: null })
  }, [client, shown, degrees])
  return shown
}
