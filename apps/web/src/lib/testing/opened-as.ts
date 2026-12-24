import type { Product } from "@airdesign/doom"
import { createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { OpenProduct } from "@/lib/open-product"

export const openedAs = (product: Product, screen: ReactNode) => createElement(OpenProduct, { value: product }, screen)

export const inDeck = (screen: ReactNode) => renderToStaticMarkup(openedAs("deck", screen))
