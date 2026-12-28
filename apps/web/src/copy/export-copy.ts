import { forEachProduct } from "./product-words.ts"

export const exportCopy = {
  again: "Export again",
  againHeadline: "Need the file again?",
  close: "Close",
  range: "Range",
  allSkipped: "Every slide is skipped. Unskip a slide to export.",
  rangeSkipped: "Every slide in this range is skipped. Choose another range or unskip a slide.",
  action: "Export",
  exporting: "Exporting…",
  exportingProgress: (done: number, total: number) => `Exporting ${String(done)} of ${String(total)}…`,
  cancel: "Cancel",
  drawingsMissing: "Unable to export. Some drawings didn’t load.",
  tryAgain: "Try again",
} as const

export const exportFileCopy = forEachProduct(({ unit, units, Units }) => ({
  slides: Units,
  from: `First ${unit}`,
  to: `Last ${unit}`,
  rangeOf: (count: number) => `Choose ${units} from 1 to ${String(count)}, first ${unit} before last.`,
  fontCapacity: `Too many fonts to export at once. Export fewer ${units}.`,
  fontsFailed: `Unable to load a font in these ${units}.`,
  chooseSlides: `Choose ${units}`,
}))
