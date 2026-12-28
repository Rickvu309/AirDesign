import type { FilmShot, Scene, Shot } from "../film.js"
import type { FlatShot } from "../flat/shot.js"
import type { Placed } from "../flat/under.js"
import type { Piece, Quality } from "../keep/pieces.js"
import type { Size } from "../light/show.js"
import type { Cost } from "../play/pace.js"
import type { Box, Letter } from "../stage/seen.js"
import type { Hit } from "../stage/set.js"

export const faceMark = "face:"
export const iconMark = "icon:"

export type Seen = {
  readonly boxes: readonly (Box | null)[]
  readonly letters: readonly Letter[]
  readonly hit: Hit | null
  readonly layers: readonly Placed[]
}

export const nothingSeen: Seen = { boxes: [], letters: [], hit: null, layers: [] }

export type LiveAsk = {
  readonly scene: Scene
  readonly shot: FilmShot
  readonly frame: number
  readonly shown: number
  readonly size: Size
  readonly budget: number
  readonly rests: boolean
  readonly sharp: boolean
}
export type StillAsk = {
  readonly scene: Scene
  readonly id: number
  readonly shot: FilmShot
  readonly frame: number
  readonly size: Size
  readonly passes: number
}
export type PictureAsk = {
  readonly scene: Scene
  readonly id: number
  readonly shots: readonly FlatShot[]
  readonly short: number
}
export type LookAsk = {
  readonly scene: Scene
  readonly id: number
  readonly shot: Shot
  readonly frame: number
  readonly x: number
  readonly y: number
}

export type ToDrawer =
  | {
      readonly kind: "pieces"
      readonly scene: Scene
      readonly pieces: readonly Piece[]
      readonly quality: Quality
      readonly spare: readonly string[]
      readonly now: boolean
      readonly heard: number
    }
  | { readonly kind: "live"; readonly ask: LiveAsk }
  | { readonly kind: "still"; readonly ask: StillAsk }
  | { readonly kind: "picture"; readonly ask: PictureAsk }
  | { readonly kind: "look"; readonly ask: LookAsk }
  | { readonly kind: "media"; readonly id: string; readonly blob: Blob | null }

export type FromDrawer =
  | { readonly kind: "media"; readonly id: string }
  | { readonly kind: "live"; readonly shown: number; readonly image: ImageBitmap }
  | { readonly kind: "still"; readonly id: number; readonly image: ImageBitmap | null }
  | { readonly kind: "looked"; readonly id: number; readonly seen: Seen }
  | { readonly kind: "drawn"; readonly key: string; readonly done: number; readonly cost: Cost | null }
  | { readonly kind: "ready"; readonly key: string }
  | { readonly kind: "failed"; readonly key: string | null; readonly reason: string }
  | { readonly kind: "lost" }

export type Playable = Pick<Piece, "key" | "at" | "frames">
export type ToPlayer =
  | { readonly kind: "list"; readonly list: readonly Playable[] }
  | { readonly kind: "frame"; readonly frame: number }
export type FromPlayer =
  | { readonly kind: "frame"; readonly frame: number; readonly image: VideoFrame }
  | { readonly kind: "missing"; readonly key: string }
  | { readonly kind: "failed"; readonly reason: string }
