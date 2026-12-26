import * as doom from "@airdesign/doom"
import { readMedia } from "@airdesign/live"
import { useEffect, useMemo, useState } from "react"
import type { PhotoOn } from "./photo-on"

function gifFrames(bytes: Uint8Array): number {
  const tableAt = (at: number) => ((bytes[at] ?? 0) & 0x80 ? 3 * 2 ** (((bytes[at] ?? 0) & 0x07) + 1) : 0)
  let at = 13 + tableAt(10)
  let frames = 0
  while (at < bytes.length && frames < 2) {
    if (bytes[at] === 0x2c) {
      frames += 1
      at += 11 + tableAt(at + 9)
    } else if (bytes[at] === 0x21) at += 2
    else break
    while (at < bytes.length && bytes[at] !== 0) at += bytes[at]! + 1
    at += 1
  }
  return frames
}

function webpFrames(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let frames = 0
  for (let at = 12; at + 8 <= bytes.length && frames < 2;) {
    if (String.fromCharCode(...bytes.subarray(at, at + 4)) === "ANMF") frames += 1
    const length = view.getUint32(at + 4, true)
    at += 8 + length + (length % 2)
  }
  return frames
}

function isStillPhoto(bytes: Uint8Array): boolean {
  switch (doom.mediaTypeOf(bytes)) {
    case "image/jpeg":
    case "image/png":
      return true
    case "image/gif":
      return gifFrames(bytes) < 2
    case "image/webp":
      return webpFrames(bytes) < 2
    default:
      return false
  }
}

type Photo = Pick<PhotoOn, "node" | "asset">
type Judged = ReadonlyMap<doom.NodeId, boolean>

const judged = new Map<string, boolean>()
const nobody: Judged = new Map()

export function useStillPhotos(
  deck: string,
  photos: readonly Photo[],
  landed: (asset: string) => boolean = () => true,
): Judged {
  const [before, setBefore] = useState(nobody)
  const wanted = photos.map(({ node, asset }) => `${node} ${asset} ${String(landed(asset))}`).join("\n")
  useEffect(() => {
    let current = true
    const tell = () => {
      if (current)
        setBefore(
          (held) =>
            new Map(
              photos.flatMap(({ node, asset }) => {
                const still = judged.get(asset) ?? held.get(node)
                return still === undefined ? [] : [[node, still] as const]
              }),
            ),
        )
    }
    const read = () => {
      const unread = [...new Set(photos.map(({ asset }) => asset))].filter(
        (asset) => !judged.has(asset) && landed(asset),
      )
      if (unread.length === 0) return tell()
      void readMedia(deck, unread, (asset, bytes) => {
        judged.set(asset, isStillPhoto(bytes))
        tell()
      })
    }
    read()
    window.addEventListener("online", read)
    return () => {
      current = false
      window.removeEventListener("online", read)
    }
  }, [deck, wanted])
  return useMemo(
    () =>
      new Map(
        photos.flatMap(({ node, asset }) => {
          const still = judged.get(asset) ?? before.get(node)
          return still === undefined ? [] : [[node, still] as const]
        }),
      ),
    [wanted, before],
  )
}

export function useStillPhoto(deck: string, photo: PhotoOn | undefined): boolean {
  const still = useStillPhotos(
    deck,
    useMemo(() => (photo === undefined ? [] : [photo]), [photo?.node, photo?.asset]),
  )
  return photo !== undefined && still.get(photo.node) === true
}
