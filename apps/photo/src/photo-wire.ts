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

export type Refusal = "picture" | "mask" | "size" | "subject"

export type PhotoDone = { readonly png: Uint8Array } | { readonly refusal: Refusal } | { readonly failed: string }

export type MatteModel = "birefnet" | "ben2" | "lucida"

export type ModelName = MatteModel | "lama"

const matteOf: Record<Subject, MatteModel> = { auto: "birefnet", hair: "ben2", glass: "lucida" }

export const modelOf = (ask: PhotoAsk): ModelName => (ask.op === "erase" ? "lama" : matteOf[ask.subject])

export type ChildSetup = { readonly model: ModelName; readonly models: string; readonly threads: number }

export const longestSide = 4_096
