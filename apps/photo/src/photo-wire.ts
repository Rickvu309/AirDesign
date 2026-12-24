export type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type PhotoAsk =
  | {
      readonly op: "cut-out"
      readonly subject: "auto" | "glass"
      readonly box?: Box | undefined
      readonly image: Uint8Array
    }
  | { readonly op: "erase"; readonly image: Uint8Array; readonly mask: Uint8Array }

export type Refusal = "picture" | "mask" | "size" | "subject"

export type PhotoDone = { readonly png: Uint8Array } | { readonly refusal: Refusal } | { readonly failed: string }

export type ModelName = "ben2" | "lucida" | "lama"

export const modelOf = (ask: PhotoAsk): ModelName =>
  ask.op === "erase" ? "lama" : ask.subject === "glass" ? "lucida" : "ben2"

export type ChildSetup = { readonly model: ModelName; readonly models: string; readonly threads: number }

export const pixelLimit = 40_000_000
