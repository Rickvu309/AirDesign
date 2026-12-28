import type { ExportFormat, ScreenshotView } from "@airdesign/catalog"
import type { FilmTold } from "@airdesign/film/flat"
import type { SentFold } from "./sent-fold.js"

export type PaintJob = {
  readonly id: number
  readonly fold?: SentFold
  readonly slide: string
  readonly width: number
  readonly height: number
  readonly view?: ScreenshotView
  readonly whole?: true
  readonly bytes: number
}

export type ExportJob = {
  readonly id: number
  readonly fold?: SentFold
  readonly format: ExportFormat
  readonly paper?: { readonly w: number; readonly h: number } | undefined
  readonly slides: readonly string[]
}

export type SheetJob = {
  readonly id: number
  readonly tiles: readonly { readonly number: number; readonly data?: string }[]
  readonly size: { readonly w: number; readonly h: number }
  readonly bytes: number
  readonly large?: boolean | undefined
}

export type FilmJob = {
  readonly id: number
  readonly fold?: SentFold
  readonly shots: readonly string[]
  readonly beats?: readonly number[] | undefined
  readonly bytes: number
}

export type CardJob = {
  readonly id: number
  readonly fold?: SentFold
  readonly shots: readonly string[]
  readonly side: number
  readonly bytes: number
}

export type CardMade = { readonly card: string }

export type FilmMade = {
  readonly sheets: readonly { readonly data: string; readonly shots: readonly string[] }[]
  readonly film: FilmTold
  readonly notes: readonly string[]
  readonly missing: boolean
}

export type Asked =
  | { readonly kind: "family"; readonly name: string }
  | { readonly kind: "file"; readonly name: string; readonly file: string }
  | { readonly kind: "asset"; readonly name: string }

export type Made =
  | { readonly data: string }
  | FilmMade
  | CardMade
  | { readonly file: string; readonly bytes: Uint8Array }
  | { readonly failure: "fonts" | "missing" | "bytes" | "failed" | "outside" | "color font" }

export type Halt = "busy" | "lost" | { readonly heavy: string }

export type FromPainter =
  | { readonly ask: number; readonly question: Asked }
  | { readonly part: number; readonly bytes: Uint8Array }
  | { readonly done: number; readonly made: Made }
  | { readonly ready: true }

export type ToPainter =
  | { readonly answer: number; readonly value: unknown }
  | { readonly answer: number; readonly failed: true }
  | { readonly job: PaintJob }
  | { readonly export: ExportJob }
  | { readonly sheet: SheetJob }
  | { readonly film: FilmJob }
  | { readonly card: CardJob }
