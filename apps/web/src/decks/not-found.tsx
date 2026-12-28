import { useEffect, useRef } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { homeCopy } from "@/copy/home-copy"
import { productCopy } from "@/copy/product-copy"
import { DecksShell } from "@/decks/decks-shell"

const words = {
  deck: { title: productCopy.deckNotFoundTitle, body: productCopy.deckNotFoundBody },
  address: { title: productCopy.addressNotFoundTitle, body: productCopy.addressNotFoundBody },
  full: { title: productCopy.deckFullTitle, body: productCopy.deckFullBody },
  unmade: { title: productCopy.deckFullTitle, body: productCopy.decksFailedBody },
  unopened: { title: productCopy.deckOpenFailed, body: productCopy.decksFailedBody },
} as const

export type NotFoundKind = keyof typeof words

export type FailedFile = { readonly why: "connection" | "server"; readonly onTryAgain: () => void }

function TryAgain({ onTryAgain }: Pick<FailedFile, "onTryAgain">) {
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => button.current?.focus(), [])
  return (
    <Button ref={button} size="lg" className="h-9" onClick={onTryAgain}>
      {productCopy.payTryAgain}
    </Button>
  )
}

export function NotFound({
  kind,
  failed,
  account,
  onSignOut,
  live = false,
}: {
  kind: NotFoundKind
  failed?: FailedFile | undefined
  account?: { email: string } | undefined
  onSignOut?: (() => void) | undefined
  live?: boolean
}) {
  return (
    <div className="screen-frame reflow-frame" data-not-found={kind} data-not-found-live={live || undefined}>
      <DecksShell account={account} onSignOut={onSignOut}>
        <h1 className="h-8 text-[length:var(--type-title)] leading-8 font-medium tracking-page-title text-foreground">
          {words[kind].title}
        </h1>
        <p
          role={failed === undefined ? undefined : "alert"}
          className="mt-2 text-[length:var(--type-body)] leading-[var(--leading-body)] text-muted-foreground"
        >
          {failed?.why === "server" ? homeCopy.serverFailedBody : words[kind].body}
        </p>
        <div className="mt-6 flex gap-2">
          {failed === undefined ? null : <TryAgain onTryAgain={failed.onTryAgain} />}
          <a
            href="/"
            className={buttonVariants({
              variant: failed === undefined ? "default" : "outline",
              size: "lg",
              className: "h-9 px-3.5",
            })}
          >
            {productCopy.goToDecks}
          </a>
        </div>
      </DecksShell>
    </div>
  )
}
