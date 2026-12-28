import * as doom from "@airdesign/doom"
import type { layersShot } from "@airdesign/film/layers"
import { hasPendingText } from "@airdesign/render"
import { sameIds } from "@/lib/doom-slice"
import type { LayersCut, ReadLayers } from "./read-film"

type Kept = {
  readonly parts: readonly unknown[]
  readonly cut: LayersCut
}

export type KeptCuts = Map<string, Kept>

export function layersReader(plan: typeof layersShot, measure: doom.Measure, kept: KeptCuts): ReadLayers {
  return (view, { id }, before, closing) => {
    const slide = view.nodes.get(id)
    const timing = doom.propOf(slide, "timing")
    if (timing === undefined) return null
    const parts = [
      measure,
      closing,
      view.bands?.has(id),
      before?.directed,
      doom.deckNode(view),
      slide,
      ...doom.descendantsOf(view, id),
    ]
    const { w, h } = doom.deckOf(view).size
    const name = `${id} ${String(w)} ${String(h)}`
    const was = kept.get(name)
    if (was !== undefined && sameIds(was.parts, parts)) return was.cut
    const layers = doom.resolveSlide(view, id, measure)
    const made = plan(view, id, layers, before, closing)
    if (made === undefined) return null
    const shot = doom.sameValue(was?.cut.shot, made.shot) ? was!.cut.shot : made.shot
    const stood = was?.cut.waits === true ? was.cut.stood : was?.cut
    const waits = layers.some(hasPendingText)
    const cut: LayersCut = {
      slide: id,
      name: doom.propOf(slide, "name") ?? "",
      directed: made.directed,
      rings: made.rings,
      spans: made.spans,
      looks: made.looks,
      shot,
      timing,
      waits,
      ...(waits && stood !== undefined
        ? { stood: { ...stood, shot: { ...stood.shot, beats: shot.beats }, timing } }
        : {}),
    }
    kept.set(name, { parts, cut })
    return cut
  }
}
