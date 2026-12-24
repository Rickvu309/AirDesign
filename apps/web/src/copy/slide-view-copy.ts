import { forEachProduct } from "./product-words.ts"

export const slideViewCopy = forEachProduct(({ unit, Unit, Units }) => ({
  listName: Units,
  gridView: "Grid view",
  slidesView: `${Units} view`,
  slideName: (number: number, count: number) => `${Unit} ${String(number)} of ${String(count)}`,
  slide: `${Unit} preview`,
  previousSlide: `Previous ${unit}`,
  nextSlide: `Next ${unit}`,
}))
