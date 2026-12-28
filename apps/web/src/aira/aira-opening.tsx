import { type RefObject, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/class-names"

export type AiraOpening = {
  readonly title: string
  readonly about: string
  readonly hint: string
  readonly attach: string
  readonly ideas: readonly string[]
}

export function useOpening(
  opening: AiraOpening | undefined,
  ready: boolean,
  field: RefObject<HTMLTextAreaElement | null> | undefined,
): boolean {
  const opened = opening !== undefined && ready
  useEffect(() => {
    if (opened && document.activeElement === document.body) field?.current?.focus()
  }, [opened, field])
  return opening !== undefined && !ready
}

export function AiraOpeningHead({ title, about }: Pick<AiraOpening, "title" | "about">) {
  return (
    <div
      className="mx-auto flex w-full max-w-180 shrink-0 flex-col items-center gap-2 px-6 pb-6 text-center"
      data-aira-welcome
    >
      <span aria-hidden="true" className="mb-2 size-10" data-aira-home />
      <h1 className="text-[length:var(--type-title)] leading-tight font-medium text-balance text-foreground">
        {title}
      </h1>
      <p className="max-w-110 text-[length:var(--type-body)] text-pretty text-muted-foreground">{about}</p>
    </div>
  )
}

export function AiraIdeas({
  ideas,
  shown,
  onPick,
}: {
  readonly ideas: readonly string[]
  readonly shown: boolean
  readonly onPick: (idea: string) => void
}) {
  return (
    <div
      className={cn(
        "mx-auto flex w-full max-w-180 shrink-0 flex-wrap justify-center gap-2 px-3 pt-1",
        !shown && "invisible",
      )}
    >
      {ideas.map((idea) => (
        <Button
          key={idea}
          type="button"
          variant="outline"
          size="compact"
          className="pointer-coarse:min-h-10"
          data-aira-chip
          onClick={() => onPick(idea)}
        >
          {idea}
        </Button>
      ))}
    </div>
  )
}
