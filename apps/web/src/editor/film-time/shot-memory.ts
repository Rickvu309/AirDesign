import * as doom from "@airdesign/doom"
import type { ShotTimes } from "@airdesign/film/layers"

type Motions = Readonly<Record<string, doom.Motion>>
type Seen = readonly doom.Node[]
export type ShotAsMade = {
  readonly seen: Seen
  readonly times: ShotTimes | undefined
  readonly timing: doom.Timing | undefined
  readonly motions: Motions
}
type Kept = { readonly asMade: ShotAsMade; readonly now: Seen }

const author: doom.Author = { kind: "person", id: "length" }

const seenIn = (view: doom.Doom, slide: doom.NodeId): Seen => [
  ...[view.nodes.get(slide)].filter((node) => node !== undefined),
  ...doom.descendantsOf(view, slide),
]
const alike = (one: Seen, other: Seen) =>
  one.length === other.length &&
  one.every((node, at) => node === other[at] || doom.sameValue({ ...node, rev: 0 }, { ...other[at], rev: 0 }))

function asItIs(view: doom.Doom, slide: doom.NodeId, times: ShotTimes | undefined): ShotAsMade {
  const seen = seenIn(view, slide)
  const motions = seen.flatMap((node) => {
    const motion = doom.propOf(node, "motion")
    return motion === undefined ? [] : [[node.id, motion] as const]
  })
  return { seen, times, timing: doom.propOf(seen[0], "timing"), motions: Object.fromEntries(motions) }
}

export function lastingWrites(view: doom.Doom, slide: doom.NodeId, shot: ShotAsMade, beats: number) {
  const { times, timing, motions } = shot
  if (timing === undefined) return []
  const paced = beats < timing.beats ? times?.retimed(beats) : undefined
  const all = [
    { node: slide, prop: "timing", value: paced?.timing(timing) ?? { ...timing, beats } } as const,
    ...Object.entries(paced?.motion(motions) ?? motions).map(
      ([id, value]) => ({ node: id as doom.NodeId, prop: "motion", value }) as const,
    ),
  ]
  return all.filter(({ node, prop, value }) => !doom.sameValue(value, doom.propOf(view.nodes.get(node), prop)))
}

export function shotMemory() {
  const kept = new Map<doom.NodeId, Kept>()
  return {
    asMade(view: doom.Doom, slide: doom.NodeId, times: ShotTimes | undefined): ShotAsMade {
      const held = kept.get(slide)
      return held !== undefined && alike(held.now, seenIn(view, slide)) ? held.asMade : asItIs(view, slide, times)
    },
    keep(view: doom.Doom, slide: doom.NodeId, asMade: ShotAsMade, writes: readonly doom.Write[]) {
      const next = doom.viewOf(view, [{ once: "length", author, writes }])
      kept.set(slide, { asMade, now: seenIn(next, slide) })
    },
  }
}
