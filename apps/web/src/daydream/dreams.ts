import { daydreamChristmasDreams } from "@/copy/daydream-christmas-copy"
import { daydreamDreams } from "@/copy/daydream-dreams-copy"
import type { Details, Family, Spec } from "@/daydream/families"
import type { LookName } from "@/daydream/looks"

type DreamSlide = {
  readonly [Each in Family]: {
    readonly family: Each
    readonly head: string
    readonly look: LookName
    readonly lay: number
    readonly detail?: Details[Each]
  }
}[Family]

type Dream = {
  readonly name: string
  readonly looks: readonly LookName[]
  readonly slides: readonly DreamSlide[]
}

const christmasDreams: readonly Dream[] = daydreamChristmasDreams
const everyday: readonly Dream[] = daydreamDreams
export const dreams: readonly Dream[] = [...everyday, ...christmasDreams]

export function nextDream(before: number | undefined, christmas: boolean, random: () => number): number {
  if (before === undefined)
    return christmas
      ? everyday.length + Math.floor(random() * christmasDreams.length)
      : Math.floor(random() * everyday.length)
  return (before + 1) % (christmas ? dreams.length : everyday.length)
}

export const dreamSpec = ({ family, head, detail }: DreamSlide): Spec =>
  ({ family, word: head.split(" ").at(-1) ?? "", heads: [head], detail: detail ?? {} }) as Spec
