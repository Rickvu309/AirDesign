import type { ProblemRules } from "@airdesign/doom"

import fills from "../files/blocks/fill.json" with { type: "json" }
import core from "../files/variables/core.json" with { type: "json" }
import wide from "../files/variables/formats/wide.json" with { type: "json" }

export const problemRules: ProblemRules = {
  onHeight: wide["layout.slide.h"],
  readable: core["size.24"],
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
