import { adminDay, adminPlural } from "./admin-copy"

const both = new Intl.ListFormat("en", { type: "conjunction" })

export const adminWaitlistCopy = {
  title: "Waitlist",
  names: { pro: "Pro", credits: "Credits" },
  all: "All",
  joined: { pro: "Joined Pro", credits: "Joined credits" },
  dateNotKept: "date not kept",
  noAccount: "No account",
  nobodyWaiting: "No one is waiting yet. People who join the Pro or credits waitlist show here.",
} as const

export function adminWaitingCount(count: number): string {
  return `${adminPlural(count, "address", "addresses")}, newest first`
}

type Waiting = { readonly list: "pro" | "credits"; readonly joined: string | null }

export function adminWaitingSince(lists: readonly Waiting[]): string {
  const waits = lists.map(({ list, joined }) => {
    const name = list === "pro" ? "Pro" : "credits"
    return joined === null ? name : `${name} since ${adminDay(joined)}`
  })
  return `Waiting for ${both.format(waits)}`
}
