import { mediaViewPath } from "./media-routes.js"

export const photoSizes = { small: { width: 854, height: 480 }, large: { width: 1600, height: 900 } } as const

export type PhotoSize = keyof typeof photoSizes

export const readPhotoSize = (name: unknown): PhotoSize | undefined =>
  name === "small" || name === "large" ? name : undefined

export function photoSizeFor(width: number, height: number): PhotoSize | undefined {
  return (["small", "large"] as const).find(
    (name) => width <= photoSizes[name].width && height <= photoSizes[name].height,
  )
}

export const photoViewPath = (deck: string, sha256: string, size: PhotoSize | "card"): string =>
  `${mediaViewPath(deck, sha256)}&size=${size}`
