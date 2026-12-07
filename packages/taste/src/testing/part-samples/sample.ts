import type { Kit } from "../../parts/define-part.js"

export type SampleNode = {
  readonly type: string
  readonly name: string
  readonly props?: Readonly<Record<string, unknown>>
  readonly children?: readonly SampleNode[]
}

export type PartSample = {
  readonly node: SampleNode
  readonly props: Readonly<Record<string, unknown>>
  readonly hard?: string | undefined
  readonly column?: number | undefined
  readonly empty?: boolean | undefined
}

export type PartSamples = (kit: Kit) => readonly PartSample[]

export type Case = { readonly hard?: string | undefined; readonly emphasis?: string | undefined }
