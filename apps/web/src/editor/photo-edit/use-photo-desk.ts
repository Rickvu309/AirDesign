import type { StoredPicture } from "@airdesign/catalog"
import { useEffect, useLayoutEffect, useSyncExternalStore } from "react"
import { toast } from "@/components/ui/toast"
import { photoCopy } from "@/copy/photo-copy"
import { readViews } from "@/editing/use-asset-urls"
import { flushPictures, whenLeft } from "../deck-session/index"
import { photoAsk, type PhotoRefusal } from "./photo-ask"
import { openPhotoDesk, type PhotoDesk } from "./photo-desk"
import type { PhotoClient, PhotoHost } from "./photo-host"
import { passOver } from "./photo-passage"

type Urls = Pick<PhotoHost, "assetUrl" | "keepUrl">
type Kept = { readonly desk: PhotoDesk; readonly load: (asset: StoredPicture) => Promise<void>; urls: Urls | undefined }

const desks = new WeakMap<PhotoClient, Kept>()

export const tellPhoto = (text: string) => toast.refusal(text, { id: "photo-edit" })

const refusalWords = (refusal: PhotoRefusal): string => {
  const words: Partial<Record<PhotoRefusal, string>> = photoCopy.refused
  return words[refusal] ?? photoCopy.refused.other
}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms)
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(timer)
        resolve()
      },
      { once: true },
    )
  })

function keptFor(client: PhotoClient, now = Date.now): Kept {
  const known = desks.get(client)
  if (known !== undefined) return known
  const load = async (asset: StoredPicture) => {
    const { urls } = kept
    if (urls === undefined) return
    if (urls.assetUrl(asset) === undefined) {
      const bytes = (await readViews(client.deck, [asset])).get(asset)
      if (bytes === undefined) return
      kept.urls?.keepUrl(asset, bytes)
    }
    const url = kept.urls?.assetUrl(asset)
    if (url === undefined) return
    const image = new Image()
    image.src = url
    await image.decode().catch(() => undefined)
  }
  const kept: Kept = {
    urls: undefined,
    load,
    desk: openPhotoDesk({
      client,
      ask: photoAsk(client.deck),
      show: load,
      landing: (node, from, to) => passOver(client, node, from, to),
      upload: () => flushPictures(client.deck),
      refused: (refusal) => tellPhoto(refusalWords(refusal)),
      now,
      pause,
    }),
  }
  desks.set(client, kept)
  whenLeft(client, () => {
    desks.delete(client)
    kept.desk.close()
  })
  return kept
}

export function usePhotoDesk(client: PhotoClient, urls?: Urls): Kept {
  const kept = keptFor(client)
  useLayoutEffect(() => {
    if (urls !== undefined) kept.urls = urls
  })
  useSyncExternalStore(kept.desk.subscribe, kept.desk.version, kept.desk.version)
  return kept
}

export function useKnownPhoto(desk: PhotoDesk, asset: StoredPicture | undefined) {
  useEffect(() => {
    if (asset === undefined) return
    let stop = new AbortController()
    const read = () => {
      stop.abort()
      stop = new AbortController()
      void desk.follow(asset, stop.signal)
    }
    read()
    window.addEventListener("online", read)
    return () => {
      stop.abort()
      window.removeEventListener("online", read)
    }
  }, [desk, asset])
  return desk.known(asset)
}
