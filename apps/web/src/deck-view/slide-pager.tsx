import type { KeyboardEvent } from "react"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { deckViewCopy } from "@/copy/deck-view-copy"
import { slideViewCopy } from "@/copy/slide-view-copy"
import { slideNumber } from "@/lib/slide-numbering"
import { useOpenProduct } from "@/lib/open-product"

export const roundButton =
  "size-12 touch-manipulation rounded-full [-webkit-tap-highlight-color:transparent] active:bg-line aria-disabled:opacity-40"

const looks = {
  card: {
    group: "flex shrink-0 items-center",
    button: "size-7",
    icon: { strokeWidth: 2 },
    titled: true,
    counter: {
      className: "min-w-9 text-center text-xs whitespace-nowrap text-(--deck-view-quiet) tabular-nums",
      "aria-live": "polite",
    },
  },
  phone: {
    group: "flex items-center justify-center gap-4",
    button: roundButton,
    icon: { size: 22 },
    titled: false,
    counter: { className: "min-w-12 text-center text-sm text-muted-foreground tabular-nums", role: "status" },
  },
} as const

export function SlidePager({
  look,
  at,
  count,
  onChoose,
  onKeyDown,
}: {
  readonly look: keyof typeof looks
  readonly at: number
  readonly count: number
  readonly onChoose: (index: number) => void
  readonly onKeyDown?: (event: KeyboardEvent) => void
}) {
  const product = useOpenProduct()
  const { group, button, icon, titled, counter } = looks[look]
  const step = (to: number, name: string, keys: string, chevron: "chevl" | "chevr") => (
    <Button
      variant="ghost"
      size="icon"
      className={button}
      aria-label={name}
      aria-keyshortcuts={keys}
      title={titled ? name : undefined}
      disabled={to < 0 || to === count}
      focusableWhenDisabled
      onClick={() => onChoose(to)}
    >
      <EditorIcon name={chevron} {...icon} />
    </Button>
  )
  return (
    <div role="group" aria-label={slideViewCopy[product].listName} onKeyDown={onKeyDown} className={group}>
      {step(at - 1, slideViewCopy[product].previousSlide, deckViewCopy.keys.previous, "chevl")}
      <span {...counter}>
        <span aria-hidden="true">{deckViewCopy.counter(slideNumber(at), count)}</span>
        <span className="sr-only">{slideViewCopy[product].slideName(slideNumber(at), count)}</span>
      </span>
      {step(at + 1, slideViewCopy[product].nextSlide, deckViewCopy.keys.next, "chevr")}
    </div>
  )
}
