import { Globe, LayoutTemplate, Link2, Lock } from "lucide-react"
import { useLayoutEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { templateCopy, type GeneralAccess } from "@/copy/template-copy"
import { cn } from "@/lib/class-names"

export type PillLine = "head" | "island"

export type PillFit = "full" | "word" | "none"

const pillGap = 12

export const pillClear = { "data-pill-clear": "" } as const

export function pillFit(
  center: number,
  obstacles: readonly { readonly left: number; readonly right: number }[],
  widths: { readonly full: number; readonly word: number },
): PillFit {
  let room = Number.POSITIVE_INFINITY
  for (const { left, right } of obstacles) {
    if (right <= center) room = Math.min(room, center - right)
    else if (left >= center) room = Math.min(room, left - center)
    else room = 0
  }
  room -= pillGap
  if (widths.full / 2 <= room) return "full"
  if (widths.word / 2 <= room) return "word"
  return "none"
}

function usePillFit() {
  const row = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const status = useRef<HTMLSpanElement>(null)
  const widths = useRef<{ full: number; word: number } | null>(null)
  const [fit, setFit] = useState<PillFit>("full")
  useLayoutEffect(() => {
    const line = row.current
    const host = line?.parentElement
    if (line === null || host === null || host === undefined) return
    const check = () => {
      const pill = button.current
      const half = status.current
      if (pill !== null && half !== null && half.isConnected) {
        const full = pill.getBoundingClientRect().width
        const cut =
          half.getBoundingClientRect().width + (half.previousElementSibling?.getBoundingClientRect().width ?? 0)
        if (full > 0)
          widths.current = { full, word: full - cut - parseFloat(getComputedStyle(pill).columnGap || "0") * 2 }
      }
      if (widths.current === null) return
      const box = line.getBoundingClientRect()
      const obstacles = [...host.querySelectorAll("[data-pill-clear]")]
        .map((el) => el.getBoundingClientRect())
        .filter((clear) => clear.bottom > box.top && clear.top < box.bottom)
      setFit(pillFit(box.left + box.width / 2, obstacles, widths.current))
    }
    check()
    const watch = new ResizeObserver(check)
    watch.observe(line)
    if (button.current !== null) watch.observe(button.current)
    for (const el of host.querySelectorAll("[data-pill-clear]")) watch.observe(el)
    return () => watch.disconnect()
  }, [])
  return { row, button, status, fit }
}

export function TemplateModePill({
  access,
  onClick,
  line = "head",
}: {
  readonly access: GeneralAccess
  readonly onClick: () => void
  readonly line?: PillLine
}) {
  const AccessIcon = access === "community" ? Globe : access === "everyone" ? Link2 : Lock
  const { row, button, status, fit } = usePillFit()
  return (
    <div
      ref={row}
      className={cn(
        "pointer-events-none absolute inset-x-0 z-20 flex items-center justify-center",
        line === "head" ? "top-0 h-14" : "top-3 h-11",
        fit === "none" && "invisible",
      )}
      data-template-pill={fit}
    >
      <Button
        ref={button}
        type="button"
        variant="template-pill"
        size="template-pill"
        data-template-badge={access}
        onClick={onClick}
      >
        <span className="inline-flex items-center gap-1.5 font-medium">
          <LayoutTemplate className="size-3.5 text-primary-strong" aria-hidden="true" />
          <span>{templateCopy.templateWord}</span>
        </span>
        {fit === "full" ? (
          <>
            <span aria-hidden="true" className="h-3.5 w-px bg-line" />
            <span
              ref={status}
              className="inline-flex items-center gap-1 text-[length:var(--type-caption)] text-muted-foreground"
            >
              <AccessIcon className="size-3" aria-hidden="true" />
              <span>{templateCopy.templateStatus[access]}</span>
            </span>
          </>
        ) : null}
      </Button>
    </div>
  )
}
