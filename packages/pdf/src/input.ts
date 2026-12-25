import type * as doom from "@airdesign/doom"
import type { Pixels } from "./pixels.js"
import type { SvgNode } from "./svg-art.js"
import type { Subsetter } from "./subset.js"

export type PdfSlide = {
  readonly id: string
  readonly name: string
  readonly nodes: readonly doom.Resolved[]
  readonly background: readonly doom.ResolvedPaint[]
}

export type PdfIcon = {
  readonly kind: "line" | "pack"
  readonly viewBox: string
  readonly nodes: readonly SvgNode[]
}

type Decode = (
  bytes: Uint8Array,
  size: { readonly w: number; readonly h: number } | undefined,
) => Promise<Pixels | undefined>

type Raster = (pdf: Uint8Array, size: { readonly w: number; readonly h: number }, scale: number) => Promise<Pixels>

export type PdfInput = {
  readonly title: string
  readonly size: { readonly w: number; readonly h: number }
  readonly paper?: { readonly w: number; readonly h: number } | undefined
  readonly slides: readonly PdfSlide[]
  readonly asset: (asset: string) => Promise<Uint8Array | undefined>
  readonly icon: (name: string, tint: doom.Hex | undefined) => Promise<PdfIcon | null>
  readonly decode?: Decode
  readonly raster: Raster
  readonly font: (face: doom.ResolvedFace) => Promise<Uint8Array>
  readonly subsetter: Subsetter
  readonly link: (nodeId: string) => string | undefined
}
