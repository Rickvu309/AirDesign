import * as z from "zod/v4"

declare const storedPictureBrand: unique symbol

export type StoredPicture = string & { readonly [storedPictureBrand]: true }

const storedPicturePattern = /^[0-9a-f]{64}$/

export function readStoredPicture(raw: unknown): StoredPicture | undefined {
  return typeof raw === "string" && storedPicturePattern.test(raw) ? (raw as StoredPicture) : undefined
}

export function storedPicture(sha256: string): StoredPicture {
  const read = readStoredPicture(sha256)
  if (read === undefined) throw new Error("stored picture")
  return read
}

export const storedPictureInput = z
  .string()
  .regex(storedPicturePattern)
  .transform((value) => value as StoredPicture)
