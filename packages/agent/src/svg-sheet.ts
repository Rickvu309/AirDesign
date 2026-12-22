import type { Element, Style } from "./svg-read.js"

export function sheetOf(_root: Element): (element: Element) => Style {
  return () => ({})
}
