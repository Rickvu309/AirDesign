import { startRules } from "@airdesign/taste"
import { childrenOf, deckProduct, slideOf, type Doom, type NodeId } from "@airdesign/doom"
import type { AiraTarget } from "@/aira/aira-target"
import { airaFileCopy } from "@/copy/aira-copy"

export function hasSlideContent(view: Doom, slides: readonly NodeId[]): boolean {
  if (slides.length > 1) return true
  const [slide] = slides
  if (slide === undefined) return false
  return childrenOf(view, slide).some((node) => {
    if (node.type !== "shape") return true
    if (node.role === "title") return node.text?.chars !== startRules.title.chars
    if (node.role === "subtitle") return node.text?.chars !== startRules.subtitle.chars
    return true
  })
}

export function resolveAiraTarget(
  view: Doom,
  slides: readonly NodeId[],
  selected: readonly NodeId[],
  layers: readonly NodeId[],
): AiraTarget | undefined {
  if (selected.length === 0) return undefined
  const selectedIds = new Set(selected)
  const picked = slides.filter((id) => selectedIds.has(id))
  const [slide] = picked
  if (slide === undefined) return undefined
  const number = slides.indexOf(slide) + 1
  const product = deckProduct(view)
  if (layers.length > 0) {
    const live = layers.filter((id) => slideOf(view, id) === slide)
    if (live.length === 0) return undefined
    return { label: airaFileCopy[product].targetLayers(live.length, number), slides: [slide], layers: live }
  }
  return {
    label:
      picked.length === 1
        ? airaFileCopy[product].targetSlide(number)
        : airaFileCopy[product].targetSlides(picked.length),
    slides: picked,
    layers: [],
  }
}
