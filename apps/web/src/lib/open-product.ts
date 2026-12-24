import type { Product } from "@airdesign/doom"
import { createContext, useContext } from "react"

const Open = createContext<Product | null>(null)

export const OpenProduct = Open.Provider

export function useOpenProduct(): Product {
  const product = useContext(Open)
  if (product === null) throw new Error("Put OpenProduct around this")
  return product
}
