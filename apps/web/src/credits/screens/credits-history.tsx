import { CreditsCards } from "@/credits/credits-cards"
import type { useCredits } from "@/credits/use-credits"

const state: ReturnType<typeof useCredits> = {
  loaded: {
    kind: "credits",
    waitlisted: false,
    credits: {
      cents: 1000,
      autoReset: false,
      history: [
        {
          id: "41",
          at: "2026-12-23T03:41:00Z",
          kind: "added",
          cents: 1000,
          note: "Thanks for testing the chart tools",
        },
        { id: "40", at: "2026-12-20T02:00:00Z", kind: "taken back", cents: -500 },
        { id: "39", at: "2026-12-19T09:00:00Z", kind: "reset", cents: -500 },
        { id: "38", at: "2026-12-18T02:00:00Z", kind: "added", cents: 1000 },
      ],
    },
  },
  busy: false,
  joiningWaitlist: false,
  waitlisted: false,
  error: "",
  waitlistFailed: false,
  reset: null,
  refresh: async () => undefined,
  change: async () => undefined,
  clearWaitlistError: () => undefined,
  openReset: () => undefined,
  closeReset: () => undefined,
}

export function CreditsHistoryScreen() {
  return (
    <main className="mx-auto flex max-w-3xl flex-col gap-3 p-10">
      <CreditsCards state={state} />
    </main>
  )
}
