import * as doom from "@airdesign/doom"
import type { ShotTimes } from "@airdesign/film/layers"

type Said = { readonly node: doom.NodeId; readonly prop: "timing" | "motion" | "origin"; readonly value: unknown }
type Form = readonly Said[]
export type ShotAsMade = { readonly form: Form; readonly shortened: boolean; readonly times?: ShotTimes | undefined }

const author: doom.Author = { kind: "person", id: "length" }

const formOf = (view: doom.Doom, slide: doom.NodeId): Form =>
  [view.nodes.get(slide), ...doom.descendantsOf(view, slide)].flatMap((node) =>
    (["timing", "motion", "origin"] as const).flatMap((prop): Form => {
      const value = doom.propOf(node, prop)
      return node === undefined || value === undefined ? [] : [{ node: node.id, prop, value }]
    }),
  )

const holds = (form: Form, now: Form) =>
  now.every(({ node, prop, value }) =>
    form.some((said) => said.node === node && said.prop === prop && doom.sameValue(said.value, value)),
  )

export const saidOf = <Prop extends Said["prop"]>({ form }: ShotAsMade, id: doom.NodeId, prop: Prop) =>
  form.find((said) => said.node === id && said.prop === prop)?.value as doom.Props[Prop] | undefined

const differing = (view: doom.Doom, all: Form): readonly doom.Write[] =>
  all.flatMap(({ node, prop, value }) => {
    const held = view.nodes.get(node)
    return held === undefined || doom.sameValue(value, doom.propOf(held, prop))
      ? []
      : [{ node, prop, value } as doom.Write]
  })

const landed = (view: doom.Doom, writes: readonly doom.Write[]) =>
  writes.length === 0 ? view : doom.viewOf(view, [{ once: "length", author, writes }])

export const standing = (view: doom.Doom, shots: readonly ShotAsMade[]) =>
  landed(
    view,
    shots.flatMap(({ form, shortened }) => (shortened ? differing(view, form) : [])),
  )

export function lastingWrites(view: doom.Doom, slide: doom.NodeId, shot: ShotAsMade, beats: number) {
  const timing = saidOf(shot, slide, "timing")
  if (timing === undefined || (shot.shortened && shot.times === undefined)) return []
  const paced = beats < timing.beats ? shot.times?.retimed(beats) : undefined
  const motions = Object.fromEntries(
    shot.form.flatMap(({ node, prop, value }) => (prop === "motion" ? [[node, value as doom.Motion]] : [])),
  )
  return differing(view, [
    { node: slide, prop: "timing", value: paced?.timing(timing) ?? { ...timing, beats } },
    ...Object.entries(paced?.motion(motions) ?? motions).map(([id, value]): Said => ({
      node: id as doom.NodeId,
      prop: "motion",
      value,
    })),
  ])
}

export function shotMemory() {
  const kept = new Map<doom.NodeId, readonly { readonly form: Form; readonly asMade: Form }[]>()
  return {
    asMade(view: doom.Doom, slide: doom.NodeId): ShotAsMade {
      const now = formOf(view, slide)
      const held = kept.get(slide)?.findLast(({ form }) => holds(form, now))
      return held === undefined ? { form: now, shortened: false } : { form: held.asMade, shortened: true }
    },
    keep(view: doom.Doom, slide: doom.NodeId, { form: asMade }: ShotAsMade, writes: readonly doom.Write[]) {
      const form = formOf(landed(view, writes), slide)
      if (!holds(asMade, form)) kept.set(slide, [...(kept.get(slide) ?? []), { form, asMade }])
    },
  }
}
