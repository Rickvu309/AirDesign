import type { Box } from "@airdesign/doom"
import { quote } from "../../tree/index.js"
import type { RowsInput } from "./rows-fit.js"
import { reorderable } from "./rows-order.js"

type Rect = Pick<Box, "x" | "y" | "w" | "h">

export class NoGutter extends Error {
  readonly from: string
  readonly to: string
  readonly cards: ReadonlyMap<string, Rect>
  constructor(from: string, to: string, cards: ReadonlyMap<string, Rect>) {
    super(`there is no clear gutter for ${quote(`${from} to ${to}`)}`)
    this.from = from
    this.to = to
    this.cards = cards
  }
}

export class LabelGutter extends Error {
  readonly from: string
  readonly to: string
  readonly cards: ReadonlyMap<string, Rect>
  readonly advise: () => string | undefined
  readonly searched: boolean
  constructor(
    from: string,
    to: string,
    cards: ReadonlyMap<string, Rect>,
    advise: () => string | undefined,
    searched: boolean,
  ) {
    super(`the label on ${quote(`${from} to ${to}`)} fits no clear gutter`)
    this.from = from
    this.to = to
    this.cards = cards
    this.advise = advise
    this.searched = searched
  }
}

export function refusedLabel(error: LabelGutter, refuse: RowsInput["refuse"]): never {
  const note = error.advise()
  if (note === undefined) throw new NoGutter(error.from, error.to, error.cards)
  try {
    return refuse("links", note)
  } catch (refusal) {
    if (refusal instanceof Error) reorderable.set(refusal, "label")
    throw refusal
  }
}
