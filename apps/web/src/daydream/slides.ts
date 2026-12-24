import type { Spec } from "@/daydream/families"
import { laysOf } from "@/daydream/figures/registry"
import { lookOrder, type LookName } from "@/daydream/looks"
import type { Build } from "@/daydream/player"
import type { Entry } from "@/daydream/space/space"
import type { TitleText } from "@/daydream/title"

type Phase = "here" | "folding" | "popping"

type Placed = {
  readonly id: number
  readonly seat: number
  readonly entry: Entry
  readonly phase: Phase
  readonly order: number
  readonly build: Build
}

export type Figured = Placed & {
  readonly kind: "figure"
  readonly spec: Spec
  readonly look: LookName
  readonly firstLook: number
  readonly lay: number
  readonly say: number
}

export type Titled = Placed & { readonly kind: "title"; readonly title: TitleText }
export type Slide = Figured | Titled

export const plainBuild: Build = { turn: 0, delay: 60, speed: 1, from: 0, hand: true }

export const rebuilt = (build: Build, change: Partial<Build>): Build => ({
  ...plainBuild,
  hand: false,
  ...change,
  turn: build.turn + 1,
})

export const isHere = (slide: Slide): boolean => slide.phase === "here"
export const isFigure = (slide: Slide): slide is Figured => slide.kind === "figure" && isHere(slide)
export const isTitle = (slide: Slide): slide is Titled => slide.kind === "title" && isHere(slide)

export const end = <Kind extends Slide>(slide: Kind, phase: Phase, order = 0): Kind => ({ ...slide, phase, order })

export function madeFigure(made: number, near: readonly Figured[], spec: Spec, entry: Entry, delay: number): Figured {
  const taken = new Set(near.slice(-3).map(({ look }) => look))
  let firstLook = made
  while (taken.has(lookOrder[firstLook % lookOrder.length]!)) firstLook += 1
  const lays = laysOf(spec.family)
  return {
    kind: "figure",
    id: made,
    seat: 1,
    entry,
    phase: "here",
    order: 0,
    build: { ...plainBuild, delay },
    spec,
    look: lookOrder[firstLook % lookOrder.length]!,
    firstLook,
    lay: lays[(made * 5 + (made >> 3)) % lays.length]!,
    say: 0,
  }
}

export const madeTitle = (id: number, title: TitleText, entry: Entry): Titled => ({
  kind: "title",
  id,
  seat: 0,
  entry,
  phase: "here",
  order: 0,
  build: plainBuild,
  title,
})
