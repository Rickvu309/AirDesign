import { type Environment, refusal, type StartRefusal, together, urlOf } from "./setting-read.js"

export type PhotoSettings = { readonly url: string; readonly secret: string }

export function readPhoto(env: Environment): PhotoSettings | StartRefusal | undefined {
  const photo = together(env, ["PHOTO_URL", "PHOTO_SECRET"] as const)
  if (photo === undefined || "refusal" in photo) return photo
  const [url, secret] = photo.values
  const protocol = urlOf(url)?.protocol
  if (protocol !== "http:" && protocol !== "https:") return refusal("PHOTO_URL", "is not an http or https address")
  return { url, secret }
}
