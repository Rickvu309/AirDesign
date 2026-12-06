import type * as doom from "@airdesign/doom"

export type PdfSlide = {
  readonly id: string
  readonly name: string
  readonly nodes: readonly doom.Resolved[]
  readonly background: readonly doom.ResolvedPaint[]
}

export type PdfInput = {
  readonly title: string
  readonly size: { readonly w: number; readonly h: number }
  readonly slides: readonly PdfSlide[]
  readonly asset: (asset: string) => Promise<Uint8Array | undefined>
  readonly font: (face: doom.ResolvedFace) => Promise<Uint8Array>
  readonly link: (nodeId: string) => string | undefined
}
