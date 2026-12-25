import { useRef, useState } from "react"
import { signOut } from "@/account/sign-out"
import { Daydream, type DaydreamHandle } from "@/daydream/daydream"
import { AiraHeadline } from "@/decks/aira-headline"
import { DecksShell } from "@/decks/decks-shell"
import { DescribeDeck } from "@/decks/describe-deck"
import type { StartOfRequest } from "@/decks/request-words/start-of-request"
import { useShellAccount, type ShellAccount } from "@/decks/shell-account"
import { handFirstRequest, peekFirstRequest } from "@/lib/first-request"
import { newFilePath } from "@/lib/new-file"

export function AiraStart({
  account,
  initial = "",
  onDescribe,
  onNavigate,
}: {
  account?: ShellAccount
  initial?: string | undefined
  onDescribe: (text: string, file: StartOfRequest) => void
  onNavigate?: (path: string) => void
}) {
  const [begun, setBegun] = useState(initial.trim() !== "")
  const [headline, setHeadline] = useState<HTMLElement | null>(null)
  const [text, setText] = useState(initial)
  const [box, setBox] = useState<HTMLFormElement | null>(null)
  const daydream = useRef<DaydreamHandle>(null)
  return (
    <div className="screen-frame reflow-frame">
      <DecksShell
        active="aira"
        {...(account ? { account, starred: account.starred, onSignOut: () => void signOut(), onNavigate } : {})}
      >
        <div
          data-aira-start
          onFocus={() => setBegun(true)}
          className="relative isolate flex h-full flex-col items-center justify-center overflow-clip md:[overflow-clip-margin:80px] bg-[radial-gradient(520px_240px_at_50%_52%,var(--blue-tint),transparent_72%)] pb-24 max-md:justify-start max-md:bg-none max-md:pt-10 max-md:pb-8"
        >
          <AiraHeadline still={begun} onRest={setHeadline} />
          <DescribeDeck
            ref={setBox}
            initial={initial}
            onText={setText}
            onDescribe={(words, file) => {
              onDescribe(words, file)
              daydream.current?.leave()
            }}
          />
          <div className="pointer-events-none absolute -inset-x-20 -top-8 bottom-0 -z-10">
            <Daydream ref={daydream} text={text} headline={headline} box={box} />
          </div>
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
      onDescribe={(text, file) => {
        handFirstRequest(text)
        navigate(newFilePath(file))
      }}
    />
  )
}
