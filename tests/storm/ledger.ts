import type * as doom from "@airdesign/doom"
import type { Redraw } from "./blocks.js"
import type { Hand, Landing } from "./rules.js"

export type Ledger = {
  readonly hand: Map<string, readonly Hand[]>
  readonly redraws: Map<string, Redraw>
  readonly restyles: Set<string>
  readonly lookFirst: Set<string>
  readonly copies: Map<string, doom.NodeId>
  readonly undos: Set<string>
  readonly landings: Landing[]
}

export const ledgerOf = (): Ledger => ({
  hand: new Map(),
  redraws: new Map(),
  restyles: new Set(),
  lookFirst: new Set(),
  copies: new Map(),
  undos: new Set(),
  landings: [],
})

export type Marks = {
  readonly hand?: readonly Hand[]
  readonly redraw?: Redraw
  readonly restyle?: boolean
  readonly lookFirst?: boolean
  readonly copy?: doom.NodeId
}

export const marked = (ledger: Ledger, once: string, marks: Marks) => {
  if (marks.hand !== undefined && marks.hand.length > 0) ledger.hand.set(once, marks.hand)
  if (marks.redraw !== undefined) ledger.redraws.set(once, marks.redraw)
  if (marks.restyle === true) ledger.restyles.add(once)
  if (marks.lookFirst === true) ledger.lookFirst.add(once)
  if (marks.copy !== undefined) ledger.copies.set(once, marks.copy)
}
