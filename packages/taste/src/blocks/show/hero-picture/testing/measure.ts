import { isText, type Layer } from "../../../../testing/layers.js"

type Slide = { readonly w: number; readonly h: number }

const inside = ({ box }: Layer, slide: Slide) =>
  Math.max(0, Math.min(box.x + box.w, slide.w) - Math.max(box.x, 0)) *
  Math.max(0, Math.min(box.y + box.h, slide.h) - Math.max(box.y, 0))

const headlines = (layers: readonly Layer[]) => layers.filter(isText).filter(({ name }) => name === "Headline")

export const heroPicture = {
  "hero-picture-share": (layers: readonly Layer[], slide: Slide) =>
    layers
      .filter(({ name }) => name === "Hero")
      .map((hero) => {
        const covered = layers.filter(({ name }) => name === "Band").reduce((sum, band) => sum + inside(band, slide), 0)
        return ((inside(hero, slide) - covered) / (slide.w * slide.h)) * 100
      }),
  "hero-picture-headline-size": (layers: readonly Layer[]) => headlines(layers).map(({ fontSize }) => fontSize),
  "hero-picture-headline-width-share": (layers: readonly Layer[], slide: Slide) =>
    headlines(layers).map(({ box }) => (box.w / slide.w) * 100),
}
