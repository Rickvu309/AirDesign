import type { ProblemRules, Product, ProductSize } from "@airdesign/doom"

import fills from "../files/blocks/fill.json" with { type: "json" }
import core from "../files/variables/core.json" with { type: "json" }
import wide from "../files/variables/formats/wide.json" with { type: "json" }
import { productFormats } from "./variables/index.js"

export const problemRules: ProblemRules = {
  onHeight: wide["layout.slide.h"],
  readable: core["size.16"],
  contrast: {
    min: core["layout.quality.minContrast"],
    large: { size: core["size.40"], min: core["layout.quality.largeTextMinContrast"] },
  },
  thinRule: core["layout.quality.thinRule"],
  imageScale: core["layout.quality.imageScale"],
  shape: {
    titleZone: core["layout.quality.titleZone"],
    sourceZone: core["layout.quality.sourceZone"],
    bodyTop: wide["layout.region.body.y"] / wide["layout.slide.h"],
    lineWidth: core["layout.quality.lineWidth"],
    markWidth: core["layout.quality.markWidth"],
    underReach: core["layout.quality.underReach"],
    emptyBand: core["layout.quality.emptyBand"],
    squeezed: core["layout.quality.squeezedChart"],
    gapSlack: core["layout.quality.titleGapSlack"],
    sourceSlack: core["layout.quality.sourceSlack"],
    sparseBlocks: fills.keep,
  },
}

type Size = { readonly w: number; readonly h: number }

const short = ({ w, h }: Size) => Math.min(w, h)
const shapeOf = (size: Size) => Number((short(size) / Math.max(size.w, size.h)).toFixed(2))
const shapeGap = (one: Size, two: Size) => Math.abs(shapeOf(one) - shapeOf(two))
const sizeGap = (one: Size, two: Size) => Math.abs(Math.log(short(one) / short(two)))

const nearestPage = (asked: Size) =>
  productFormats.page.toSorted(
    (a, b) => shapeGap(asked, a.size) - shapeGap(asked, b.size) || sizeGap(asked, a.size) - sizeGap(asked, b.size),
  )[0]!

function pageRules(asked: Size): ProblemRules {
  const { size, safe, text } = nearestPage(asked)
  const grown = short(asked) / short(size)
  const scale = (text.smallest * grown) / core["size.16"]
  const covered = safe !== undefined && asked.h > asked.w && shapeGap(asked, size) === 0
  return {
    onHeight: asked.h,
    readable: core["size.16"] * scale,
    contrast: {
      min: core["layout.quality.minContrast"],
      large: { size: core["size.40"] * scale, min: core["layout.quality.largeTextMinContrast"] },
    },
    thinRule: core["layout.quality.thinRule"] * scale,
    imageScale: core["layout.quality.imageScale"],
    loneWordScale: scale,
    ...(covered ? { safe: { top: Math.round(safe.top * grown), bottom: Math.round(safe.bottom * grown) } } : {}),
  }
}

const rulesOf = {
  deck: () => problemRules,
  page: pageRules,
} satisfies Record<Product, (size: Size) => ProblemRules>

export const problemRulesOf = (size: ProductSize): ProblemRules => rulesOf[size.product](size)

export function blockRulesOf(size: ProductSize): ProblemRules {
  const { safe: _safe, ...rules } = problemRulesOf(size)
  return rules
}
