import type { ProblemRules, Product, ProductSize } from "@airdesign/doom"

import fills from "../files/blocks/fill.json" with { type: "json" }
import core from "../files/variables/core.json" with { type: "json" }
import wide from "../files/variables/formats/wide.json" with { type: "json" }
import { nearestPage, smallestWords } from "./variables/index.js"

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

function pageRules(asked: Size): ProblemRules {
  const { format, grown, sameShape } = nearestPage(asked)
  const { safe, text } = format
  const scale = (text.smallest * grown) / core["size.16"]
  const covered = safe !== undefined && asked.h > asked.w && sameShape
  return {
    onHeight: asked.h,
    readable: smallestWords(asked),
    contrast: {
      min: core["layout.quality.minContrast"],
      large: { size: core["size.40"] * scale, min: core["layout.quality.largeTextMinContrast"] },
    },
    thinRule: core["layout.quality.thinRule"] * scale,
    imageScale: core["layout.quality.imageScale"],
    loneWordScale: scale,
    crossingScale: scale,
    ...(covered ? { safe: { top: Math.round(safe.top * grown), bottom: Math.round(safe.bottom * grown) } } : {}),
  }
}

const rulesOf = {
  deck: () => problemRules,
  page: pageRules,
  motion: () => problemRules,
} satisfies Record<Product, (size: Size) => ProblemRules>

export const problemRulesOf = (size: ProductSize): ProblemRules => rulesOf[size.product](size)

export function blockRulesOf(size: ProductSize): ProblemRules {
  const { safe: _safe, ...rules } = problemRulesOf(size)
  return rules
}

export function rulesDrawnAt(rules: ProblemRules, scale: number): ProblemRules {
  const { onHeight, readable, contrast, thinRule, loneWordScale, crossingScale } = rules
  return {
    ...rules,
    onHeight: onHeight / scale,
    readable: readable / scale,
    ...(contrast === undefined
      ? {}
      : { contrast: { ...contrast, large: { ...contrast.large, size: contrast.large.size / scale } } }),
    ...(thinRule === undefined ? {} : { thinRule: thinRule / scale }),
    ...(loneWordScale === undefined ? {} : { loneWordScale: loneWordScale / scale }),
    ...(crossingScale === undefined ? {} : { crossingScale: crossingScale / scale }),
  }
}
