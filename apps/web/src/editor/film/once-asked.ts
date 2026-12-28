import type { AiraNow } from "@/aira/aira-remote"
import { forgetOpeningDeck } from "@/lib/first-request"

export const onceAsked = (deck: string, onNow: (now: AiraNow) => void) => (now: AiraNow) => {
  if (now.count > 0) forgetOpeningDeck(deck)
  onNow(now)
}
