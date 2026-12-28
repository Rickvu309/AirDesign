import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { ConversationEmptyState } from "@/components/ai-elements/conversation"
import { airaCopy, airaFileCopy, airaStarters } from "@/copy/aira-copy"
import { productCopy } from "@/copy/product-copy"
import { useOpenProduct } from "@/lib/open-product"
import type { Product } from "@airdesign/doom"

export type WelcomePlace = "centered" | "docked"
type WelcomeContext = keyof (typeof airaStarters)[Product]
export type WelcomeSuggestions = Readonly<Partial<Record<WelcomeContext, readonly string[]>>>
export type WelcomeStarter = { readonly label: string; readonly onPick: () => void }

export function AiraWelcome({
  off = false,
  notOffered = false,
  context = "empty",
  place = "centered",
  starter,
  suggestions,
  onStarter,
}: {
  off?: boolean
  notOffered?: boolean
  context?: WelcomeContext
  place?: WelcomePlace
  starter?: WelcomeStarter | undefined
  suggestions?: WelcomeSuggestions | undefined
  onStarter: (text: string) => void
}) {
  const product = useOpenProduct()
  const description = off
    ? `${airaCopy.offHere} ${airaFileCopy[product].offHereBody}`
    : notOffered
      ? `${airaCopy.notOffered} ${airaFileCopy[product].notOfferedBody}`
      : airaCopy.welcome
  const starters =
    off || notOffered
      ? null
      : [
          ...(starter === undefined ? [] : [starter]),
          ...(suggestions?.[context] ?? airaStarters[product][context]).map((label) => ({
            label,
            onPick: () => onStarter(label),
          })),
        ].map(({ label, onPick }) => (
          <Button
            key={label}
            type="button"
            variant="outline"
            size="wrap-dense"
            className={
              place === "docked"
                ? "min-h-11 justify-between gap-2 active:translate-y-0"
                : "justify-between gap-2 active:translate-y-0"
            }
            data-aira-chip
            onClick={onPick}
          >
            {label}
            <EditorIcon name="arrowr" size={13} tone="quiet" />
          </Button>
        ))
  if (place === "docked")
    return (
      <div
        className="flex min-h-0 flex-1 flex-col justify-end-safe gap-2 overflow-y-auto px-3 pt-3 pb-2"
        data-aira-welcome
      >
        <p className="text-sm text-pretty text-muted-foreground">{description}</p>
        {starters === null ? null : <div className="flex w-full flex-col gap-2">{starters}</div>}
      </div>
    )
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 pt-3 pb-4" data-aira-welcome>
      <ConversationEmptyState
        icon={<span aria-hidden="true" className="size-10" data-aira-home />}
        title={productCopy.agentName}
        description={description}
      >
        {starters === null ? null : <div className="mt-2 flex w-full max-w-62 flex-col gap-1.5">{starters}</div>}
      </ConversationEmptyState>
    </div>
  )
}
