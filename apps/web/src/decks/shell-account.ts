import { deckRoutes } from "@airdesign/catalog"
import { useEffect, useState } from "react"
import { starredFiles, type StarredFile } from "@/decks/deck-listing"
import { post } from "@/decks/deck-request"
import { discardOpening } from "@/decks/discard-opening"
import { openingDeck } from "@/lib/first-request"

export type ShellAccount = { readonly email: string; readonly starred?: readonly StarredFile[] }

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
          starred: starredFiles(listing.decks, listing.trash),
        })
    }
    void refresh()
    const focused = () => void refresh()
    window.addEventListener("focus", focused)
    return () => window.removeEventListener("focus", focused)
  }, [])
  return account
}
