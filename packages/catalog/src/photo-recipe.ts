import * as z from "zod/v4"

import { type StoredPicture, storedPictureInput } from "./stored-picture.js"
import { deckInput, fieldRefusalOf, inputRefusal, readInput } from "./wire.js"

const photoSliders = ["exposure", "contrast", "warmth", "saturation"] as const
type PhotoSlider = (typeof photoSliders)[number]

export type PhotoBox = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type PhotoMark =
  | { readonly box: PhotoBox }
  | { readonly points: readonly (readonly [number, number])[]; readonly width: number }

export const autoLightMost = 160

export type PhotoRecipe = {
  readonly straighten?: number
  readonly light?: "auto" | ({ readonly auto?: number } & { readonly [Slider in PhotoSlider]?: number })
  readonly look?: { readonly like: StoredPicture }
  readonly cutOut?: { readonly subject?: "auto" | "hair" | "glass"; readonly box?: PhotoBox }
  readonly erase?: readonly PhotoMark[]
}

export const photoShadowName = (photo: string | undefined): string => `${photo ?? "Photo"} shadow`

const photoLimits = { straighten: 15, marks: 40, points: 400 } as const

const fraction = z.number().min(0).max(1)
const side = z.number().gt(0).max(1)
const slider = z.number().min(-100).max(100).exactOptional()
const spill = 1e-6

const boxInput = z
  .strictObject({ x: fraction, y: fraction, w: side, h: side })
  .refine(({ x, y, w, h }) => x + w <= 1 + spill && y + h <= 1 + spill)

const markInput = z.union([
  z.strictObject({ box: boxInput }),
  z.strictObject({
    points: z
      .array(z.tuple([fraction, fraction]))
      .min(1)
      .max(photoLimits.points),
    width: side,
  }),
])

const photoRecipeInput = z.strictObject({
  straighten: z.number().min(-photoLimits.straighten).max(photoLimits.straighten).exactOptional(),
  light: z
    .union([
      z.literal("auto"),
      z.strictObject({
        auto: z.number().min(0).max(autoLightMost).exactOptional(),
        exposure: slider,
        contrast: slider,
        warmth: slider,
        saturation: slider,
      }),
    ])
    .exactOptional(),
  look: z.strictObject({ like: storedPictureInput }).exactOptional(),
  cutOut: z
    .strictObject({ subject: z.enum(["auto", "hair", "glass"]).exactOptional(), box: boxInput.exactOptional() })
    .exactOptional(),
  erase: z.array(markInput).max(photoLimits.marks).exactOptional(),
})

export const photoForms = {
  straighten: "Degrees from -15 to 15. More than 0 turns the picture clockwise.",
  light:
    '"auto", or { exposure, contrast, warmth, saturation }, each from -100 to 100, and auto from 0 to 160, how much of the automatic light to use, where 100 is "auto".',
  look: "{ like: the hash of another picture in this deck }.",
  cutOut:
    '{ subject: "auto", "hair" or "glass", box: { x, y, w, h } around the subject }, both optional, the box in fractions of the picture from 0 to 1.',
  erase:
    "A list of up to 40 marks, each { box: { x, y, w, h } } or { points: [[x, y], ...], width }, in fractions of the original picture from 0 to 1.",
} as const satisfies Record<keyof PhotoRecipe, string>

function settledLight(light: PhotoRecipe["light"]): PhotoRecipe["light"] {
  if (typeof light !== "object") return light
  const moved = Object.entries(light).filter(([, value]) => value !== 0)
  if (moved.length === 0) return undefined
  return moved.length === 1 && light.auto === 100 ? "auto" : Object.fromEntries(moved)
}

const settled = ({ straighten, light, look, cutOut, erase }: PhotoRecipe): PhotoRecipe => {
  const lit = settledLight(light)
  return {
    ...(straighten === undefined || straighten === 0 ? {} : { straighten }),
    ...(lit === undefined ? {} : { light: lit }),
    ...(look === undefined ? {} : { look }),
    ...(cutOut === undefined ? {} : { cutOut: cutOut.subject === "auto" ? withoutSubject(cutOut) : cutOut }),
    ...(erase === undefined || erase.length === 0 ? {} : { erase }),
  }
}

const withoutSubject = ({ box }: NonNullable<PhotoRecipe["cutOut"]>) => (box === undefined ? {} : { box })

const readRecipe = readInput(photoRecipeInput, fieldRefusalOf(photoForms))

export function readPhotoRecipe(raw: unknown) {
  const read = readRecipe(raw)
  if (!read.ok) return read
  const { ok: _ok, ...recipe } = read
  return { ok: true as const, recipe: settled(recipe) }
}

const photoInput = z.strictObject({ deck: deckInput, sha256: storedPictureInput, recipe: photoRecipeInput })
const readPhotoFields = readInput(photoInput, inputRefusal)

export const readPhotoEdit = Object.assign(
  (raw: unknown) => {
    const read = readPhotoFields(raw)
    if (!read.ok) return read
    const { deck, sha256, recipe } = read
    return { ok: true as const, deck, sha256, recipe: settled(recipe) }
  },
  { input: photoInput },
)

export const readPhotoAsk = readInput(z.strictObject({ deck: deckInput, sha256: storedPictureInput }), inputRefusal)
