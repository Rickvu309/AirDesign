import { buttonVariants } from "@/components/ui/button"
import { productCopy } from "@/copy/product-copy"
import { DecksShell } from "@/decks/decks-shell"

const words = {
  deck: { title: productCopy.deckNotFoundTitle, body: productCopy.deckNotFoundBody },
  address: { title: productCopy.addressNotFoundTitle, body: productCopy.addressNotFoundBody },
  full: { title: productCopy.deckFullTitle, body: productCopy.deckFullBody },
} as const

export type NotFoundKind = keyof typeof words

export function NotFound({
  kind,
  account,
  onSignOut,
  live = false,
}: {
  kind: NotFoundKind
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
        <p className="mt-2 text-[length:var(--type-body)] leading-[var(--leading-body)] text-muted-foreground">
          {words[kind].body}
        </p>
        <a href="/" className={buttonVariants({ size: "lg", className: "mt-6 h-9 px-3.5" })}>
          {productCopy.goToDecks}
        </a>
      </DecksShell>
    </div>
  )
}
