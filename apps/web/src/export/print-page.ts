import type { ProductSize } from "@airdesign/doom"
import { paperOf } from "@airdesign/taste"

type PrintPage = {
  readonly rule: string
  readonly w: number
  readonly h: number
  readonly paintWidth: number
}

const printWidth = 1280
const cssPerInch = 96
const pointsPerInch = 72
const millimetresPerInch = 25.4
const edgeBleedPoints = 0.4

const inches = (px: number) => `${String(Number((px / cssPerInch).toFixed(4)))}in`

const pageRule = (w: string, h: string) => `@page { size: ${w} ${h}; margin: 0; }`

function sheetPx(millimetres: number): number {
  const points = Math.round((millimetres / millimetresPerInch) * pointsPerInch) + edgeBleedPoints
  return Number(((points / pointsPerInch) * cssPerInch).toFixed(2))
}

export function printPage(size: ProductSize): PrintPage {
  const paper = paperOf(size)
  if (paper === undefined) {
    const h = (printWidth * size.h) / size.w
    return { rule: pageRule(inches(printWidth), inches(h)), w: printWidth, h: Math.round(h), paintWidth: printWidth }
  }
  const w = sheetPx(paper.w)
  const h = sheetPx(paper.h)
  return {
    rule: pageRule(`${String(w)}px`, `${String(h)}px`),
    w,
    h,
    paintWidth: Math.max(w, (h * size.w) / size.h),
  }
}
