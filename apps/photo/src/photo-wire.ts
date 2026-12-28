import type { PlaceAsk, Placed } from "./place/place.ts"
import type { Recording, Shots } from "./record/record.ts"
import type { Said } from "./split/reading.ts"
import type { Split } from "./split/answer.ts"
import type { PictureLayer, ShapeLayer, WordsLayer } from "./split/layers.ts"
import type { Cutting } from "./split/sheets.ts"

export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type Subject = "auto" | "hair" | "glass"

export type PhotoAsk =
  | {
      readonly op: "cut-out"
      readonly subject: Subject
      readonly box?: Box | undefined
      readonly image: Uint8Array
    }
  | { readonly op: "erase"; readonly image: Uint8Array; readonly mask: Uint8Array }
  | {
      readonly op: "split"
      readonly image: Uint8Array
      readonly words: readonly string[]
      readonly crop?: Box | undefined
      readonly spare?: boolean | undefined
    }
  | ({ readonly op: "place"; readonly image: Uint8Array } & PlaceAsk)
  | { readonly op: "words"; readonly image: Uint8Array }

export type FilmAsk =
  | { readonly op: "recording"; readonly file: string }
  | { readonly op: "shots"; readonly file: string; readonly seconds: readonly number[]; readonly widest: number }

export type Refusal = "picture" | "mask" | "size" | "subject" | "film"

type Standing = Omit<Extract<Placed, { readonly works: true }>, "depth"> & { readonly depth: Uint8Array }

export type SplitLayer = ShapeLayer | WordsLayer | (Omit<PictureLayer, "rgba" | "piece"> & Cutting)
export type SplitDone = Omit<Split, "layers"> & {
  readonly layers: readonly SplitLayer[]
  readonly sheets: readonly Uint8Array[]
}

export type PhotoDone =
  | { readonly png: Uint8Array }
  | { readonly placed: Standing | Extract<Placed, { readonly works: false }> }
  | { readonly split: SplitDone }
  | { readonly words: readonly Said[]; readonly width: number; readonly height: number }
  | { readonly recording: Recording }
  | Shots
  | { readonly refusal: Refusal }
  | { readonly failed: string }

export type MatteModel = "birefnet" | "ben2" | "lucida"

export type ModelName = MatteModel | "lama" | "place" | "split" | "film"

const matteOf: Record<Subject, MatteModel> = { auto: "birefnet", hair: "ben2", glass: "lucida" }

export function modelOf(ask: PhotoAsk | FilmAsk): ModelName {
  if (ask.op === "erase") return "lama"
  if (ask.op === "cut-out") return matteOf[ask.subject]
  if (ask.op === "recording" || ask.op === "shots") return "film"
  return ask.op === "words" ? "split" : ask.op
}

export type ChildSetup = { readonly model: ModelName; readonly models: string; readonly threads: number }

export const longestSide = 4_096
