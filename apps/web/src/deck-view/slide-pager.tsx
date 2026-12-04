import type { KeyboardEvent } from "react"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { deckViewCopy } from "@/copy/deck-view-copy"
import { slideListCopy } from "@/copy/slide-list-copy"
import { slideNumber } from "@/lib/slide-numbering"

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
    <div role="group" aria-label={slideListCopy.listName} onKeyDown={onKeyDown} className={group}>
      {step(at - 1, deckViewCopy.previousSlide, deckViewCopy.keys.previous, "chevl")}
      <span {...counter}>
        <span aria-hidden="true">{deckViewCopy.counter(slideNumber(at), count)}</span>
        <span className="sr-only">{slideListCopy.slideName(slideNumber(at), count)}</span>
      </span>
      {step(at + 1, deckViewCopy.nextSlide, deckViewCopy.keys.next, "chevr")}
    </div>
  )
}
