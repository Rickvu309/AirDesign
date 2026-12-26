import type { NodeId } from "./ids.js"
import type { WriteKey } from "./props.js"

type ExpectCode =
  | "node-id"
  | "node-id-or-null"
  | "theme-color"
  | "font-name"
  | "icon-name"
  | "target-role"
  | "hex"
  | "color-or-none"
  | "fill"
  | "nonempty-string"
  | "string"
  | "safe-string"
  | "object"
  | "list"
  | "boolean"
  | "pair"
  | "quad"
  | "link"
  | "link-or-none"
  | "language-tag"
  | "padding"
  | "crop-sides"
  | "single-line"
  | "end-arrow"
  | "move-nodes"
  | "layer"
  | "unlocked-layer"
  | "slide-place"
  | "slide"
  | "read-slide-id"
  | "read-slide-group"
  | "populated-slide-group"
  | "group-slide-or-null"
  | "other-slide-group"
  | "other-slide-or-null"
  | "slide-group-or-new"
  | "slide-or-group"
  | "after-slide"
  | "before-or-after-group"
  | "before-group-only"
  | "first-in-group"
  | "copyable-node"
  | "valid-piece"
  | "block-root"
  | "unique-names"
  | "slide-or-frame"
  | "deck-look"
  | "variables-intent"
  | "product-fixed"
  | "destination-slide"
  | "after-sibling"
  | "same-parent"
  | "frame"
  | "target"
  | "slide-role"
  | "needs-text"
  | "crop-fit"
  | "insert-or-text"
  | "needs-layout"
  | "flow-layout"
  | "layout-places"
  | "grid-tracks"
  | "stroke-sides"
  | "line-attachment"
  | "path-data"
  | "horizontal-align"
  | "picture-fill"
  | "gradient-stops"
  | "gradient-opacities"
  | "adjust-handles"
  | "named-icon"
  | "batch"
  | "content-room"
  | "short-name"
  | "half-beats"
  | "film-file"
  | "shot-within-itself"

export type Expectation =
  | { readonly code: ExpectCode }
  | { readonly code: "number-range" | "integer-range"; readonly min: number; readonly max: number }
  | { readonly code: "list-min"; readonly min: number }
  | { readonly code: "one-of"; readonly options: readonly string[] }
  | { readonly code: "path-length"; readonly max: number }
  | { readonly code: "words-found"; readonly has: number }
  | { readonly code: "text-paragraphs" | "text-spans" | "layer-depth"; readonly max: number; readonly has: number }

export const refusalKinds = [
  "shape",
  "limit",
  "cycle",
  "person",
  "missing",
  "stale",
  "run-fenced",
  "last-slide",
] as const

export type Refusal = {
  readonly refused: (typeof refusalKinds)[number]
  readonly node?: NodeId
  readonly prop?: WriteKey
  readonly field?: string
  readonly fault?: "missing" | "unknown" | "form" | "needs"
  readonly expect?: Expectation
}

export function refuse(refused: Refusal["refused"], node?: NodeId, prop?: WriteKey): Refusal {
  return {
    refused,
    ...(node === undefined ? {} : { node }),
    ...(prop === undefined ? {} : { prop }),
  }
}

export function isRefusal(result: unknown): result is Refusal {
  return typeof result === "object" && result !== null && "refused" in result
}
