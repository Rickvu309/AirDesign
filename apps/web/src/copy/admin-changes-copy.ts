import type { AdminChange } from "@airdesign/catalog"

import { creditAmount } from "./credits-copy"

export const adminChangesCopy = {
  title: "Changes",
  note: "What admins and their agents did, newest first. Nobody can edit or delete an entry.",
  all: "All changes",
  empty: "No changes yet. Adding credits or handling feedback shows here.",
} as const

export function adminChangeTitle(change: AdminChange): string {
  switch (change.kind) {
    case "credits added":
      return `Added ${creditAmount(change.cents)} in credits`
    case "credits taken back":
      return `Took back ${creditAmount(change.cents)} in credits`
    case "feedback handled":
      return "Marked feedback as handled"
    case "feedback reopened":
      return "Reopened feedback"
  }
}

export function adminWho(by: string): string {
  return by === "" ? "an admin who deleted their account" : by
}

export function adminChangeBy({ by, agent }: { readonly by: string; readonly agent: boolean | null }): string {
  const who = adminWho(by)
  if (agent === null) return `By ${who}`
  return agent ? `By an agent of ${who}` : `By ${who}, by hand`
}
