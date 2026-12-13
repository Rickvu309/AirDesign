import { type Hex, embeddedPng, mediaAlpha } from "@airdesign/doom"
import { keepMedia } from "@airdesign/live"
import { useEffect, useState } from "react"
import { pictureColor, readPicture } from "@/editing/picture-file"
import { mediaUrl, readViews } from "@/editing/use-asset-urls"
import { flushPictures } from "./use-media-flush"

const sha = /^[0-9a-f]{64}$/

export async function storePicture(deck: string, file: Blob): Promise<string | null> {
  const picture = await readPicture(file)
  if (typeof picture === "string") return null
  const asset = await keepMedia(deck, picture.bytes)
  void flushPictures(deck)
  return asset
}

export type ShownPicture = { readonly url: string; readonly alpha: boolean; readonly color?: Hex }

export function useShownPicture(deck: string, asset: string | undefined): ShownPicture | null {
  const [shown, setShown] = useState<(ShownPicture & { readonly asset: string }) | null>(null)
  useEffect(() => {
    if (asset === undefined || !sha.test(asset)) return
    let current = true
    let made: string | null = null
    void readViews(deck, [asset]).then((found) => {
      const bytes = found.get(asset)
      if (!current || bytes === undefined) return
      made = mediaUrl(bytes)
      if (made === null) return
      const url = made
      const alpha = mediaAlpha(bytes)
      setShown({ asset, url, alpha })
      if (!alpha) return
      void pictureColor(bytes).then((color) => {
        if (current && color !== undefined) setShown({ asset, url, alpha, color })
      })
    })
    return () => {
      current = false
      if (made !== null) URL.revokeObjectURL(made)
    }
  }, [deck, asset])
  if (asset !== undefined && embeddedPng(asset) !== null) return { url: asset, alpha: true }
  return asset !== undefined && shown?.asset === asset ? shown : null
}
