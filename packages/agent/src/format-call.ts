import * as doom from "@airdesign/doom"

import { refused, type Answer } from "./answer.js"
import type { Plan } from "./execute-ops.js"
import { inFormat, notKept } from "./film-formats.js"
import { named } from "./layer-words.js"

const hasLayers = (slide: doom.Node) => doom.propOf(slide, "timing") !== undefined

export type InFormat = { readonly shape: doom.FilmShape; readonly source: doom.Doom }

export const seenAs = ({ format }: Pick<Plan, "format">, fold: doom.Doom) =>
  format === undefined ? fold : doom.inShape(fold, format.shape)

export function formatEntered(plan: Plan, shape: doom.FilmShape): string | undefined {
  if (doom.slidesOf(plan.view).every((slide) => !hasLayers(slide)))
    return "A format lays out shots made of layers, and this film has none. Its photos fill every format by themselves."
  if (plan.format !== undefined) return "One call works in one format. Send the other in another call."
  if (plan.intents.length > 0)
    return "Put format before every change in the script: one call works on the film itself or in one format."
  plan.format = { shape, source: plan.view }
  plan.view = seenAs(plan, plan.view)
  plan.session = plan.sessionOn(plan.view)
  return undefined
}

export const barredIn = ({ format }: Plan, verb: string): Answer | undefined =>
  format === undefined || inFormat.includes(verb)
    ? undefined
    : refused("field", { note: `A format takes no ${verb}. It takes ${inFormat.join(", ")}.` })

export function unkeptIn({ format, view }: Plan): Answer | undefined {
  if (format === undefined) return undefined
  const photo = doom
    .slidesOf(view)
    .find(
      (slide) =>
        !hasLayers(slide) &&
        [slide, ...doom.descendantsOf(view, slide.id)].some((node) => format.source.nodes.get(node.id) !== node),
    )
  if (photo !== undefined)
    return refused("field", {
      note: `${named(format.source, photo.id)} is a shot of photos, which fills every format by itself. Change it in a call without format.`,
    })
  const kept = doom.keptIn(format.source, format.shape, view)
  return "why" in kept ? notKept(format.source, kept) : undefined
}

export function formatLeft(plan: Plan): readonly doom.Intent[] {
  if (plan.format === undefined) return []
  const { source, shape } = plan.format
  const kept = doom.keptIn(source, shape, plan.view)
  if ("why" in kept) throw new Error(`a format kept ${kept.why} it can't keep`)
  if (plan.intents.length === 0) return []
  plan.view = source
  plan.session = plan.sessionOn(source)
  plan.intents.length = plan.intentOps.length = 0
  plan.changedWrites.clear()
  return [
    ...(kept.motion.size > 0 ? [{ op: "film" as const, motion: kept.motion }] : []),
    ...[...kept.timing].map(([target, timing]) => ({ op: "film" as const, shot: { target, timing } })),
  ]
}
