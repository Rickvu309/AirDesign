import type { Hex } from "@airdesign/doom"

export type PaintJob = {
  readonly id: number
  readonly fold: unknown
  readonly slide: string
  readonly width: number
  readonly height: number
  readonly bytes: number
}

export type Asked =
  | { readonly kind: "family"; readonly name: string }
  | { readonly kind: "file"; readonly name: string; readonly file: string }
  | { readonly kind: "asset"; readonly name: string }
  | { readonly kind: "icon"; readonly name: string; readonly tint: Hex | undefined }

export type Made = { readonly data: string } | { readonly failure: "fonts" | "bytes" | "failed" }

export type FromPainter =
  | { readonly ask: number; readonly question: Asked }
  | { readonly done: number; readonly made: Made }

export type ToPainter =
  | { readonly answer: number; readonly value: unknown }
  | { readonly answer: number; readonly failed: true }
  | { readonly job: PaintJob }
