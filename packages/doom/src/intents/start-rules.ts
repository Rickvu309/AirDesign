import type { DeckLook, Product } from "../model/index.js"
import type { Intent } from "./intent-read.js"
import type { LayerKind } from "../model/index.js"

type StartContent = Omit<
  Extract<Intent, { readonly op: "insert"; readonly kind: LayerKind } | { readonly op: "paste" }>,
  "parent"
>
export type Placeholder = { readonly name: string; readonly chars: string }
export type SlideContent = (look: DeckLook) => {
  readonly text: readonly StartContent[]
  readonly grid: readonly StartContent[]
}

export type StartRules = {
  readonly deckName: Readonly<Record<Product, string>>
  readonly title: Placeholder
  readonly subtitle: Placeholder
  readonly slideName: Readonly<Record<Product, string>>
}
