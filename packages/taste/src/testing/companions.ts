export type Companion = {
  readonly block: string
  readonly h: number
  readonly props: Readonly<Record<string, unknown>>
}

const companions: Readonly<Record<string, Companion>> = {
  "callout-box": {
    block: "column",
    h: 440,
    props: { title: "Quarterly revenue is on track to reach $59M in Q4 2026" },
  },
}

export const companionOf = (block: string): Companion | undefined => companions[block]
