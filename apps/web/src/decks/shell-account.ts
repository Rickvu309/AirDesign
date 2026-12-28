import { deckRoutes } from "@airdesign/catalog"
import { useEffect, useState } from "react"
import { starredFiles, type StarredFile } from "@/decks/deck-listing"
import { post } from "@/decks/deck-request"
import { discardOpenings } from "@/decks/discard-opening"
import { tellVideosOpen } from "@/lib/new-file"

export type ShellAccount = { readonly email: string; readonly starred?: readonly StarredFile[] }

export function useShellAccount(): ShellAccount {
  const [account, setAccount] = useState<ShellAccount>({ email: "" })
  useEffect(() => {
    async function refresh() {
      await discardOpenings()
      const listing = await post(deckRoutes.list.path, {}).catch(() => ({ ok: false }))
      if (listing.ok) {
        tellVideosOpen(listing.account)
        setAccount({
          email: listing.account.email,
          starred: starredFiles(listing.decks, listing.trash),
        })
      }
    }
    void refresh()
    const focused = () => void refresh()
    window.addEventListener("focus", focused)
    return () => window.removeEventListener("focus", focused)
  }, [])
  return account
}
