import type { ProductSize, Theme } from "@airdesign/doom"

import { nearestPage } from "./variables/index.js"

export function newTextSize(theme: Theme, size: ProductSize): number | undefined {
  if (size.product !== "page") return undefined
  const { format, grown } = nearestPage(size)
  const body = Math.round(format.text.body * grown)
  return body > theme.textStyles.body.size ? body : undefined
}
