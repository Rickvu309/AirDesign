import type { Product } from "@airdesign/doom"

import oneProduct from "../files/one-product-guides.json" with { type: "json" }

const keptFor: Readonly<Record<Product, readonly string[]>> = oneProduct

export const readBy = (guide: string, product: Product): boolean =>
  !Object.values(keptFor).some((names) => names.includes(guide)) || keptFor[product].includes(guide)

const mark = new RegExp(`^\\{\\{(${[...Object.keys(keptFor), "end"].join("|")})\\}\\}$`)

export function forProduct(text: string, product: Product): string {
  let only: string | undefined
  const kept: string[] = []
  for (const line of text.split("\n")) {
    const marked = mark.exec(line)?.[1]
    if (marked === "end" && only === undefined) throw new Error("A guide closes a product's passage it never opened.")
    if (marked !== undefined) only = marked === "end" ? undefined : marked
    else if (only === undefined || only === product) kept.push(line)
  }
  if (only !== undefined) throw new Error(`A guide leaves its ${only} passage open: end it with {{end}}.`)
  return kept.join("\n")
}
