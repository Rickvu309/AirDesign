import type { MouseEvent, PointerEvent, RefObject } from "react"
import type { GridCarry } from "./canvas-carry"

export type StoredLogo = { readonly asset: string; readonly name: string; readonly url: string | undefined }

export type LayerActionOption = {
  readonly key: string
  readonly label: string
  readonly shortcut?: string | undefined
  readonly words: string
  readonly run: () => void
}

export type ActionRun = {
  readonly icon: (name: string) => void
  readonly picture: (file: File, name?: string) => void
  readonly exportAs: (format: "pdf" | "pptx") => void
  readonly stored: () => readonly StoredLogo[]
  readonly reuse: (asset: string, name: string) => void
  readonly layers?: () => readonly LayerActionOption[]
}

export type CanvasHandoff = {
  down: (event: PointerEvent<HTMLDivElement>) => void
  editAt: (event: MouseEvent<HTMLDivElement>) => void
  cancel: () => boolean
}

export type CanvasCard = {
  readonly handoff: RefObject<CanvasHandoff | null>
  readonly onBlank: () => void
  readonly onMode: (mode: "elements" | "text") => void
  readonly onRun: (run: ActionRun) => void
  readonly pointAt?: (client: { readonly x: number; readonly y: number }) => { readonly x: number; readonly y: number }
  readonly carry?: GridCarry
}
