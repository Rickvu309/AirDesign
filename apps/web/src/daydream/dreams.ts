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

export const dreams: readonly Dream[] = daydreamDreams

export const dreamSpec = ({ family, head, detail }: DreamSlide): Spec =>
  ({ family, word: head.split(" ").at(-1) ?? "", heads: [head], detail: detail ?? {} }) as Spec
