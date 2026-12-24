import { useState } from "react"
import { signOut } from "@/account/sign-out"
import { AiraHeadline } from "@/decks/aira-headline"
import { DecksShell } from "@/decks/decks-shell"
import { DescribeDeck } from "@/decks/describe-deck"
import { useShellAccount, type ShellAccount } from "@/decks/shell-account"
import { handFirstRequest, peekFirstRequest } from "@/lib/first-request"

export function AiraStart({
  account,
  initial = "",
  onDescribe,
  onNavigate,
}: {
  account?: ShellAccount
  initial?: string | undefined
  onDescribe: (text: string) => void
  onNavigate?: (path: string) => void
}) {
  const [begun, setBegun] = useState(initial.trim() !== "")
  return (
    <div className="screen-frame reflow-frame">
      <DecksShell
        active="aira"
        {...(account ? { account, starred: account.starred, onSignOut: () => void signOut(), onNavigate } : {})}
      >
        <div
          data-aira-start
          onFocus={() => setBegun(true)}
          className="flex h-full flex-col items-center justify-center overflow-clip md:[overflow-clip-margin:80px] bg-[radial-gradient(520px_240px_at_50%_52%,var(--blue-tint),transparent_72%)] pb-24 max-md:justify-start max-md:bg-none max-md:pt-10 max-md:pb-8"
        >
          <AiraHeadline still={begun} />
          <DescribeDeck initial={initial} onDescribe={onDescribe} />
        </div>
      </DecksShell>
    </div>
  )
}

export function AiraPage({ navigate }: { navigate: (path: string) => void }) {
  const account = useShellAccount()
  return (
    <AiraStart
      account={account}
      initial={peekFirstRequest() ?? ""}
      onNavigate={navigate}
      onDescribe={(text) => {
        handFirstRequest(text)
        navigate("/s")
      }}
    />
  )
}
