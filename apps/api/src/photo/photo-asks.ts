import type { DeckHost } from "@airdesign/agent"
import type { PhotoMark, PhotoRecipe } from "@airdesign/catalog"

import type { LightSide } from "./photo-shadow.js"

export type AgentPhoto = NonNullable<DeckHost["photo"]>
export type Recorded = Awaited<ReturnType<AgentPhoto["recording"]>>

export type Place = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

export type UprightAsk = {
  readonly kind: "upright"
  readonly bytes: Uint8Array
  readonly marks?: readonly PhotoMark[] | undefined
  readonly whole?: boolean | undefined
}
export type Upright =
  | { readonly bytes: Uint8Array; readonly mask?: Uint8Array | undefined }
  | { readonly refusal: "picture" }

export type FinishAsk = {
  readonly kind: "finish"
  readonly source: Uint8Array
  readonly recipe: Pick<PhotoRecipe, "straighten" | "light" | "look">
  readonly cut?: Uint8Array | undefined
  readonly shape?: Uint8Array | undefined
  readonly like?: Uint8Array | undefined
}
export type Finished =
  | "same"
  | { readonly bytes: Uint8Array; readonly width: number; readonly height: number; readonly alpha: boolean }
  | { readonly refusal: "picture" | "size" }

export type ShadowAsk = {
  readonly kind: "shadow"
  readonly bytes: Uint8Array
  readonly side: LightSide
  readonly strength: number
  readonly ground: readonly [number, number, number]
}
export type Shaded =
  | { readonly bytes: Uint8Array; readonly place: Place }
  | { readonly refusal: "solid" | "cut" | "picture" }

export type PhotoAsk = UprightAsk | FinishAsk | ShadowAsk
