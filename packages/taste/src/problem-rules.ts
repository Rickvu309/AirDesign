import type { ProblemRules } from "@airdesign/doom"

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
}
