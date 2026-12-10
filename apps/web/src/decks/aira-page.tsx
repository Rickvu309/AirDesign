import { signOut } from "@/account/sign-out"
import { AiraTile } from "@/components/ui/aira-tile"
import { productCopy } from "@/copy/product-copy"
import { DecksShell } from "@/decks/decks-shell"
import { DescribeDeck } from "@/decks/describe-deck"
import { useShellAccount, type ShellAccount } from "@/decks/shell-account"
import { handFirstRequest, peekFirstRequest } from "@/lib/first-request"

export function AiraStart({
  account,
  initial,
  onDescribe,
  onNavigate,
}: {
  account?: ShellAccount
  initial?: string | undefined
  onDescribe: (text: string) => void
  onNavigate?: (path: string) => void
}) {
  return (
    <div className="screen-frame reflow-frame">
      <DecksShell
        active="aira"
        {...(account ? { account, starred: account.starred, onSignOut: () => void signOut(), onNavigate } : {})}
      >
        <div
          data-aira-start
          className="flex h-full flex-col items-center justify-center bg-[radial-gradient(520px_240px_at_50%_52%,var(--blue-tint),transparent_72%)] pb-24 max-md:justify-start max-md:bg-none max-md:pt-10 max-md:pb-8"
        >
          <AiraTile large />
          <h1 className="mt-6 mb-9 text-center text-[length:var(--type-display)] leading-[var(--leading-display)] font-semibold tracking-[-0.035em] text-foreground max-md:text-[length:var(--type-title)]">
            {productCopy.storyHeadline}
          </h1>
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
