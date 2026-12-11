import { brandImage, readStoredPicture, type StoredPicture, webImage } from "@airdesign/catalog"
import type { PersonAsk } from "./deck-host.js"
import * as doom from "@airdesign/doom"

import { told, type Answer } from "./answer.js"
import { imagesPerCall } from "./budget.js"

type ImageRefusal =
  | "address"
  | "private"
  | "unreachable"
  | "status"
  | "type"
  | "size"
  | "timeout"
  | "unknown"
  | "absent"
  | "many"
  | "full"
  | "store"
  | "none"
  | "small"
  | "lookups"
  | "busy"

export type NamedImage =
  | {
      readonly ok: true
      readonly asset: StoredPicture
      readonly width?: number
      readonly height?: number
      readonly alpha?: boolean
      readonly vector?: boolean
      readonly brand?: { readonly name: string; readonly color?: doom.Hex }
      readonly fetched?: readonly string[]
    }
  | { readonly ok: false; readonly refusal: ImageRefusal; readonly fetched?: readonly string[] }
  | { readonly ok: false; readonly refusal: "ask"; readonly ask: PersonAsk }

export type NamedImages = ReadonlyMap<string, NamedImage>

export const imageReasons = {
  address: "it is not an https address on the default port with no user name.",
  private: "it leads to a private or local network, which AirDesign never fetches.",
  unreachable: "its server could not be reached, or it redirected more than three times.",
  status: "its server did not answer with the file.",
  type: "the file is not a PNG, JPEG, GIF, WebP or SVG that AirDesign can read.",
  size: "the file is 10 MB or more, the image or the pictures inside an SVG are over 40 megapixels, or the SVG is over 1 MB or 10,000 elements or would take a browser too long to draw.",
  timeout: "its server did not send the file within 10 seconds.",
  unknown: "it is not an https address, brand:<name or domain>, or an image hash from this deck or uploadLink().",
  absent: "this deck holds no picture with that hash.",
  many: `the call names more than ${String(imagesPerCall)} images. Send the rest in another call.`,
  full: "the deck or this account is at its storage limit. Tell the person.",
  store: "the file could not be stored. Try again later.",
  none: "no logo was found for that brand. Try its domain, such as brand:stripe.com.",
  small: "its site only offers icons under 64 px, which print blurry.",
  lookups:
    "this account looked up as many new brands this hour as this server allows. Use an image already in the deck, or try again later.",
  busy: "AirDesign is busy reading other pictures right now. Try again in a minute.",
} as const satisfies Record<ImageRefusal, string>

const usable = (name: string) =>
  webImage(name) || readStoredPicture(name) !== undefined || brandImage(name) !== undefined

export function imageName(intent: doom.Intent): string | undefined {
  const fill = "fill" in intent ? intent.fill : undefined
  const name = typeof fill === "object" && "image" in fill ? fill.image : undefined
  return name === undefined || !usable(name) ? undefined : name
}

export function pictureSizes(images: NamedImages): ReadonlyMap<string, doom.Natural> {
  return new Map(
    [...images.values()].flatMap((image) =>
      image.ok && image.width !== undefined && image.height !== undefined
        ? [
            [
              image.asset,
              {
                width: image.width,
                height: image.height,
                ...(image.alpha === undefined ? {} : { alpha: image.alpha }),
                ...(image.vector === true ? { vector: true } : {}),
              },
            ] as const,
          ]
        : [],
    ),
  )
}

export function withAsset(intent: doom.Intent, images: NamedImages): doom.Intent {
  const fill = "fill" in intent ? intent.fill : undefined
  const found = typeof fill === "object" && "image" in fill ? images.get(fill.image) : undefined
  if (found?.ok !== true) return intent
  const named = intent.op === "insert" && intent.name === undefined && found.brand !== undefined
  return { ...intent, fill: { image: found.asset }, ...(named ? { name: found.brand!.name } : {}) } as doom.Intent
}

const personFetches =
  "AirDesign fetches a picture address only when the person gave it, or from a known picture source. Only the person can allow this one, and nothing landed: ask them for the picture, or use one already in the deck."

export function pictureProblem(address: string, field: string, images: NamedImages | undefined): Answer | undefined {
  const found = images?.get(address)
  if (found !== undefined && "ask" in found)
    return told(false, { ok: false, refusal: "person", field, ask: found.ask, note: personFetches })
  const reason = !usable(address)
    ? imageReasons.unknown
    : images === undefined || found?.ok === true
      ? undefined
      : found === undefined
        ? "it was not fetched."
        : imageReasons[found.refusal]
  if (reason === undefined) return undefined
  return told(false, {
    ok: false,
    refusal: "field",
    field,
    note: `${JSON.stringify(address)} was not used because ${reason}`,
  })
}

export function imageProblem(intent: doom.Intent, images: NamedImages | undefined): Answer | undefined {
  const fill = "fill" in intent ? intent.fill : undefined
  const address = typeof fill === "object" && "image" in fill ? fill.image : undefined
  return address === undefined ? undefined : pictureProblem(address, "fill", images)
}

export function fetchedAddresses(images: Iterable<NamedImage>): readonly string[] {
  return [...images].flatMap((image) => ("fetched" in image ? (image.fetched ?? []) : []))
}

export function storedAssets(images: NamedImages): ReadonlyMap<string, StoredPicture> {
  return new Map([...images].flatMap(([name, image]) => (image.ok ? [[name, image.asset] as const] : [])))
}
