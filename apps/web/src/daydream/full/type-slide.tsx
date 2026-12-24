import type { Family } from "@/daydream/families"
import type { FullProps } from "@/daydream/figures/figure"
import { Cut, DropCap, Echo, Equaliser, faced, Fields, LargeWord, Orbit, Stretched } from "@/daydream/full/type-sets"

const sets = [LargeWord, Echo, Fields, Cut, Orbit, DropCap, Equaliser, Stretched]

export function TypeSlide<Which extends Family>({ word, look, turn }: FullProps<Which>) {
  const Set = sets[turn % sets.length]!
  return <Set {...faced({ word, look })} />
}
