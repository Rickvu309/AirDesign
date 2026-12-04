import { deckRoutes } from "@airdesign/catalog"
import { useEffect, useState } from "react"
import { post } from "@/decks/deck-request"
import { discardOpening } from "@/decks/discard-opening"
import { openingDeck } from "@/lib/first-request"

type Listed = { readonly deck: string; readonly name: string; readonly starred?: boolean }
export type ShellAccount = { readonly email: string; readonly starred?: readonly Listed[] }

export function useShellAccount(): ShellAccount {
  const [account, setAccount] = useState<ShellAccount>({ email: "" })
  useEffect(() => {
    async function refresh() {
      const noted = openingDeck()
      if (noted !== undefined) await discardOpening(noted)
      const listing = await post(deckRoutes.list.path, {}).catch(() => ({ ok: false }))
      if (listing.ok)
        setAccount({
          email: listing.account.email,
          starred: listing.decks.filter((deck: Listed) => deck.starred === true),
        })
    }
    void refresh()
    const focused = () => void refresh()
    window.addEventListener("focus", focused)
    return () => window.removeEventListener("focus", focused)
  }, [])
  return account
}
