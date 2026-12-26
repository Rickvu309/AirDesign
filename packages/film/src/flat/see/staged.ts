import * as doom from "@airdesign/doom"
import { type Carried, carriedOver } from "../carried.js"
import { type Directed, type Plan, planOf } from "../plan/plan.js"
import type { FlatShot } from "../shot.js"

export type Staged = {
  readonly plan: Plan
  readonly shot: FlatShot
  readonly kept: Partial<Omit<Carried, "shot">>
  readonly before: Staged | undefined
}

export function directedOf(
  fold: doom.Doom,
  slide: doom.NodeId,
  layers: readonly doom.Resolved[],
): Directed | undefined {
  const timing = doom.propOf(fold.nodes.get(slide), "timing")
  if (timing === undefined) return undefined
  const { theme, size } = doom.deckOf(fold)
  const within = doom.descendantsOf(fold, slide)
  const said = <Key extends "motion" | "name">(key: Key) =>
    Object.fromEntries(
      within.flatMap((node) => {
        const value = doom.propOf(node, key)
        return value === undefined ? [] : [[node.id, value]]
      }),
    )
  return {
    id: slide,
    size: { w: size.w, h: size.h },
    ground: doom.slideBackground(fold, slide)[0] ?? null,
    layers,
    timing,
    motion: said("motion"),
    names: said("name"),
    color: (color) => doom.resolveColor(color, theme),
  }
}

export function stagedOf(film: readonly (Directed | undefined)[]): readonly (Staged | undefined)[] {
  const staged: (Staged | undefined)[] = []
  for (const [at, directed] of film.entries()) {
    const [before, was] = [staged[at - 1], film[at - 1]]
    if (directed === undefined) {
      staged.push(undefined)
      continue
    }
    const plan = planOf(directed, was)
    if (before === undefined || plan.shot.same === undefined) {
      staged.push({ plan, shot: plan.shot, kept: {}, before })
      continue
    }
    const { same: _, sounds: __, ...left } = before.plan.shot
    const { shot, ...kept } = carriedOver(left, plan.shot, plan.shot.same)
    staged.push({ plan, shot, kept, before })
  }
  return staged
}
