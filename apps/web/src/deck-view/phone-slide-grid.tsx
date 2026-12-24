import * as doom from "@airdesign/doom"
import { useLayoutEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { slideViewCopy } from "@/copy/slide-view-copy"
import { cn } from "@/lib/class-names"
import { slideNumber } from "@/lib/slide-numbering"
import { useRoom, ViewSlide } from "./view-slide"
import { useOpenProduct } from "@/lib/open-product"

const gap = 12
const columnsAt = (width: number) => (width >= 560 ? 3 : 2)

export function PhoneSlideGrid({
  view,
  slides,
  at,
  assetUrl,
  onChoose,
}: {
  readonly view: doom.Doom
  readonly slides: readonly doom.NodeId[]
  readonly at: number
  readonly assetUrl: (name: string) => string | undefined
  readonly onChoose: (index: number) => void
}) {
  const product = useOpenProduct()
  const [list, room] = useRoom("grid")
  const current = useRef<HTMLButtonElement>(null)
  const inner = room === null ? 0 : room.width - 2 * 16
  const columns = columnsAt(inner)
  const width = Math.max(0, Math.floor((inner - gap * (columns - 1)) / columns))
  useLayoutEffect(() => {
    if (width > 0) current.current?.scrollIntoView({ block: "nearest" })
  }, [width])
  return (
    <nav
      ref={list}
      aria-label={slideViewCopy[product].listName}
      data-phone-slide-grid
      className="absolute inset-0 overflow-y-auto overscroll-contain bg-canvas px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <ol className="grid" style={{ gridTemplateColumns: `repeat(${String(columns)}, minmax(0, 1fr))`, gap }}>
        {slides.map((slide, index) => (
          <li key={slide} className="flex flex-col gap-1">
            <span className="relative block">
              <span
                className={cn(
                  "block overflow-hidden rounded-xs shadow-[0_0_0_1px_var(--black-10)]",
                  index === at && "shadow-[0_0_0_2px_var(--primary-strong)]",
                )}
              >
                {width > 0 ? (
                  <ViewSlide
                    view={view}
                    slide={slide}
                    width={width}
                    assetUrl={assetUrl}
                    picked={[]}
                    onPick={undefined}
                  />
                ) : null}
              </span>
              <Button
                ref={index === at ? current : undefined}
                variant="slide-card"
                size="bare"
                className="absolute inset-0"
                aria-label={slideViewCopy[product].slideName(slideNumber(index), slides.length)}
                aria-current={index === at ? "true" : undefined}
                onClick={() => onChoose(index)}
              />
            </span>
            <span aria-hidden="true" className="text-xs text-muted-foreground tabular-nums">
              {slideNumber(index)}
            </span>
          </li>
        ))}
      </ol>
    </nav>
  )
}
