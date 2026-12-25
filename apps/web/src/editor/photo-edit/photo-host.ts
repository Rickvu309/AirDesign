import type * as doom from "@airdesign/doom"
import type { SlideGeometry } from "@/editing/slide-geometry"
import type { EditorClient } from "../deck-session/index"

export type PhotoClient = Pick<EditorClient, "deck" | "view" | "push" | "subscribe" | "role">

export type PhotoHost = {
  readonly client: PhotoClient
  readonly view: doom.Doom
  readonly slide: doom.NodeId
  readonly geometry: SlideGeometry
  readonly selected: readonly doom.NodeId[]
  readonly slideBox: { readonly current: HTMLElement | null }
  readonly assetUrl: (asset: string) => string | undefined
  readonly keepUrl: (asset: string, bytes: Uint8Array) => void
  readonly quiet: boolean
  readonly crop?: {
    readonly on: boolean
    readonly start: (node: doom.NodeId) => void
    readonly end: () => void
  }
}
