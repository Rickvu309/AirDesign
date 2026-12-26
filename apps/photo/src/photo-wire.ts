import type { PlaceAsk, Placed } from "./place/place.ts"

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
  | ({ readonly op: "place"; readonly image: Uint8Array } & PlaceAsk)

export type Refusal = "picture" | "mask" | "size" | "subject"

type Standing = Omit<Extract<Placed, { readonly works: true }>, "depth"> & { readonly depth: Uint8Array }

export type PhotoDone =
  | { readonly png: Uint8Array }
  | { readonly placed: Standing | Extract<Placed, { readonly works: false }> }
  | { readonly refusal: Refusal }
  | { readonly failed: string }

export type MatteModel = "birefnet" | "ben2" | "lucida"

export type ModelName = MatteModel | "lama" | "place"

const matteOf: Record<Subject, MatteModel> = { auto: "birefnet", hair: "ben2", glass: "lucida" }

export const modelOf = (ask: PhotoAsk): ModelName =>
  ask.op === "erase" ? "lama" : ask.op === "place" ? "place" : matteOf[ask.subject]

export type ChildSetup = { readonly model: ModelName; readonly models: string; readonly threads: number }

export const longestSide = 4_096
