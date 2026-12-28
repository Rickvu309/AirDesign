import { brandImage, dataImage, designImage, readStoredPicture, type StoredPicture, webImage } from "@airdesign/catalog"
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
  | "stopped"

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
  unknown:
    "it is not an https address, a data: image, brand:<name or domain>, a design: name that photos() gave, or an image hash from this deck or uploadLink().",
  absent: "this deck holds no picture with that hash.",
  many: `the call names more than ${String(imagesPerCall)} images. Send the rest in another call.`,
  full: "the deck or this account is at its storage limit. Tell the person.",
  store: "the file could not be stored. Try again later.",
  none: "no logo was found for that brand. Try its domain, such as brand:stripe.com.",
  small: "its site only offers icons under 64 px, which print blurry.",
  lookups:
    "this account looked up as many new brands this hour as this server allows. Use an image already in the deck, or try again later.",
  busy: "AirDesign is busy reading other pictures right now. Try again in a minute.",
  stopped:
    "AirDesign had to stop before it had read the whole file. Try again. If it stops again, use a simpler picture.",
} as const satisfies Record<ImageRefusal, string>

const usable = (name: string) =>
  webImage(name) ||
  dataImage(name) ||
  readStoredPicture(name) !== undefined ||
  brandImage(name) !== undefined ||
  designImage(name) !== undefined

const dataHeader = /^data:[^,]{0,200},?/

const shown = (name: string) => {
  const header = dataHeader.exec(name)?.[0]
  return header === undefined ? name : `${header}…`
}

type Fill = NonNullable<Extract<doom.Intent, { op: "update" }>["fill"]>
type Painted = Exclude<Fill, readonly unknown[]>

const paintsOf = (fill: Fill | undefined): readonly Painted[] =>
  fill === undefined ? [] : Array.isArray(fill) ? fill : [fill as Painted]

const imageOf = (paint: Painted) => (typeof paint === "object" && "image" in paint ? paint.image : undefined)

const imagesIn = (intent: doom.Intent): readonly string[] =>
  paintsOf("fill" in intent ? intent.fill : undefined).flatMap((paint) => {
    const image = imageOf(paint)
    return image === undefined ? [] : [image]
  })

export const imageNames = (intent: doom.Intent): readonly string[] => [...new Set(imagesIn(intent).filter(usable))]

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
  if (fill === undefined || imagesIn(intent).length === 0) return intent
  const stored = (paint: Painted): Painted => {
    const image = imageOf(paint)
    const found = image === undefined ? undefined : images.get(image)
    return found?.ok === true ? { ...(paint as object), image: found.asset } : paint
  }
  const first = images.get(imagesIn(intent)[0]!)
  const brand = first?.ok === true ? first.brand : undefined
  const named = intent.op === "insert" && intent.name === undefined && brand !== undefined
  const next = Array.isArray(fill) ? (fill as readonly Painted[]).map(stored) : stored(fill as Painted)
  return { ...intent, fill: next, ...(named ? { name: brand.name } : {}) } as doom.Intent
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
    note: `${JSON.stringify(shown(address))} was not used because ${reason}`,
  })
}

export function imageProblem(intent: doom.Intent, images: NamedImages | undefined): Answer | undefined {
  for (const address of imagesIn(intent)) {
    const problem = pictureProblem(address, "fill", images)
    if (problem !== undefined) return problem
  }
  return undefined
}

export function fetchedAddresses(images: Iterable<NamedImage>): readonly string[] {
  return [...images].flatMap((image) => ("fetched" in image ? (image.fetched ?? []) : []))
}

export function storedAssets(images: NamedImages): ReadonlyMap<string, StoredPicture> {
  return new Map([...images].flatMap(([name, image]) => (image.ok ? [[name, image.asset] as const] : [])))
}
