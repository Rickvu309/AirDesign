import type { Landing } from "./rules.js"

export const runUndoneAfter = (at: Landing, landings: readonly Landing[]): boolean =>
  at.run !== undefined &&
  landings.findLast((landing) => landing.rev > at.rev && landing.runUndo?.run === at.run)?.runUndo?.undone === true
