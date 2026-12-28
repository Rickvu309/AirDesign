import * as doom from "@airdesign/doom"
import { Filmstrip } from "@airdesign/render"
import { useLayoutEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { slideViewCopy } from "@/copy/slide-view-copy"
import { cn } from "@/lib/class-names"
import type { AssetUrls } from "@/editing/use-asset-urls"
import { slideNumber } from "@/lib/slide-numbering"
import { fitWidth, useRoom, ViewSlide } from "./view-slide"
import { useOpenProduct } from "@/lib/open-product"

const gap = 12
const padding = 16
const numberHeight = 20
const columnsAt = (width: number) => (width >= 560 ? 3 : 2)

export function PhoneSlideGrid({
  view,
  slides,
  at,
  thumbAt,
  onChoose,
}: {
  readonly view: doom.Doom
  readonly slides: readonly doom.NodeId[]
  readonly at: number
  readonly thumbAt: AssetUrls["thumbAt"]
  readonly onChoose: (index: number) => void
}) {
  const product = useOpenProduct()
  const [list, room] = useRoom("grid")
  const current = useRef<HTMLButtonElement>(null)
  const inner = room === null ? 0 : room.width - 2 * padding
  const columns = columnsAt(inner)
  const width = Math.max(0, Math.floor((inner - gap * (columns - 1)) / columns))
  const rowRoom = room === null ? 0 : room.height - 2 * padding - numberHeight
  const { size } = doom.deckOf(view)
  const picture = fitWidth({ width, height: Math.max(width, rowRoom) }, size)
  useLayoutEffect(() => {
    if (width > 0) current.current?.scrollIntoView({ block: "nearest" })
  }, [width])
  const assetUrl = thumbAt(picture, doom.deckOf(view).size)
  return (
    <nav
      ref={list}
      aria-label={slideViewCopy[product].listName}
      data-phone-slide-grid
      data-slide-list
      className="absolute inset-0 overflow-y-auto overscroll-contain bg-canvas px-4 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      <ol className="grid" style={{ gridTemplateColumns: `repeat(${String(columns)}, minmax(0, 1fr))`, gap }}>
        {slides.map((slide, index) => (
          <li
            key={slide}
            className="mx-auto flex w-full flex-col gap-1"
            style={picture < width ? { maxWidth: picture } : undefined}
          >
            <span className="relative block">
              <span
                className={cn(
                  "block overflow-hidden rounded-xs shadow-[0_0_0_1px_var(--black-10)]",
                  index === at && "shadow-[0_0_0_2px_var(--primary-strong)]",
                )}
              >
                {width > 0 ? (
                  <Filmstrip
                    className="bg-white"
                    width={picture}
                    height={Math.round((picture * size.h) / size.w)}
                    paint={() => (
                      <ViewSlide
                        view={view}
                        slide={slide}
                        width={picture}
                        assetUrl={assetUrl}
                        picked={[]}
                        onPick={undefined}
                      />
                    )}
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
