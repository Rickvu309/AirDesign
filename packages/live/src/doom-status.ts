import type * as doom from "@airdesign/doom"

export type DeckStatus =
  | { readonly kind: "saved" }
  | { readonly kind: "saving" }
  | { readonly kind: "offline" }
  | { readonly kind: "failing" }
  | { readonly kind: "blocked" }
  | { readonly kind: "storage-failed" }
  | {
      readonly kind: "set-aside"
      readonly edits: number
      readonly tooLarge: boolean
      readonly full?: "account" | "deck" | "size"
    }

export type Reach = "reached" | "offline" | "failing" | "blocked"

const plain = {
  saved: { kind: "saved" },
  saving: { kind: "saving" },
  offline: { kind: "offline" },
  failing: { kind: "failing" },
  blocked: { kind: "blocked" },
  storageFailed: { kind: "storage-failed" },
} as const satisfies Record<string, DeckStatus>

export function statusOf(
  shown: {
    readonly unsent: number
    readonly reach: Reach
    readonly kept: boolean
    readonly aside: readonly { readonly refused: doom.Refusal["refused"]; readonly field?: string }[]
  },
  last: DeckStatus,
): DeckStatus {
  const { aside } = shown
  if (aside.length > 0) {
    const edits = aside.length
    const limited = aside.filter((notice) => notice.refused === "limit")
    const full = limited
      .map((notice) => notice.field)
      .find((field) => field === "account" || field === "deck" || field === "size")
    const tooLarge = limited.some(
      (notice) => notice.field !== "account" && notice.field !== "deck" && notice.field !== "size",
    )
    return last.kind === "set-aside" && last.edits === edits && last.tooLarge === tooLarge && last.full === full
      ? last
      : { kind: "set-aside", edits, tooLarge, ...(full === undefined ? {} : { full }) }
  }
  if (shown.unsent === 0) return plain.saved
  if (!shown.kept) return plain.storageFailed
  return shown.reach === "reached" ? plain.saving : plain[shown.reach]
}
