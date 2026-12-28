import * as doom from "@airdesign/doom"
import type { ReactNode } from "react"
import { OpenProduct } from "@/lib/open-product"
import type { EditorClient } from "./deck-session/index"
import { FilmScreen } from "./film/index"
import type { EditorStart } from "./shell/index"

export function ProductScreen({
  children,
  ...opened
}: {
  readonly client: EditorClient
  readonly id: string
  readonly start: EditorStart
  readonly shareLive: boolean
  readonly children: ReactNode
}) {
  const product = doom.deckProduct(opened.client.view())
  return <OpenProduct value={product}>{product === "motion" ? <FilmScreen {...opened} /> : children}</OpenProduct>
}
