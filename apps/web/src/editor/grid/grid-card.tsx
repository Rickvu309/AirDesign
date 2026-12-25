import * as doom from "@airdesign/doom"
import { SlidePaint } from "@airdesign/render"
import { memo, useState, type CSSProperties, type ReactNode } from "react"
import { slideListCopy, slideSkipCopy } from "@/copy/slide-list-copy"
import { slideViewCopy } from "@/copy/slide-view-copy"
import { slideNumberLabel } from "@/lib/slide-numbering"
import { GridGapAdd } from "./grid-gap-add"
import type { GridNumberPlacement } from "./grid-number"
import type { GridCard as Placed } from "@/editing/grid-layout"
import { SkippedSlide } from "../slide-list/index"
import { Thumb } from "../deck-session/index"
import { useOpenProduct } from "@/lib/open-product"

export const GridCard = memo(function GridCard({
  card,
  placement,
  count,
  view,
  painted,
  waiting,
  current,
  selected,
  multiple,
  reachable,
  skipped,
  assetUrl,
  lifted,
  shiftX,
  shiftY,
  still,
  taking,
  tinted,
  wrapped,
  addGap,
  addEnd,
  onAdd,
  live,
}: {
  readonly card: Placed
  readonly placement: GridNumberPlacement
  readonly count: number
  readonly view: doom.Doom
  readonly painted: boolean
  readonly waiting: boolean
  readonly current: boolean
  readonly selected: boolean
  readonly multiple: boolean
  readonly reachable: boolean
  readonly skipped: boolean
  readonly assetUrl: (asset: string) => string | undefined
  readonly lifted: boolean
  readonly shiftX: number
  readonly shiftY: number
  readonly still: boolean
  readonly taking: boolean
  readonly tinted: boolean
  readonly wrapped: boolean
  readonly addGap: number | null
  readonly addEnd: boolean
  readonly onAdd: (index: number) => void
  readonly live?: ReactNode
}) {
  const product = useOpenProduct()
  const number = card.index + 1
  const [hovered, setHovered] = useState(false)
  const hover = { onPointerEnter: () => setHovered(true), onPointerLeave: () => setHovered(false) }
  const place: CSSProperties = {
    left: card.left,
    top: card.top,
    width: card.width,
    height: card.height,
    transform: shiftX === 0 && shiftY === 0 ? undefined : `translate(${String(shiftX)}px, ${String(shiftY)}px)`,
    transition: still ? "none" : "transform var(--ease-panel)",
  }
  return (
    <div
      className={live === undefined ? "absolute" : "absolute z-2"}
      style={place}
      data-grid-card
      data-selected={selected || undefined}
      data-number-placement={placement}
      data-lifted={lifted || undefined}
      data-taking={taking ? "" : undefined}
      data-hovered={hovered || undefined}
      data-group-tint={tinted || undefined}
      data-wrapped={wrapped || undefined}
    >
      <span data-grid-overlay>
        <span aria-hidden="true" data-grid-halo />
      </span>
      <button
        type="button"
        aria-current={current ? "true" : undefined}
        aria-label={
          multiple && selected
            ? slideListCopy[product].selectedName(number, count)
            : slideViewCopy[product].slideName(number, count)
        }
        aria-description={skipped ? slideSkipCopy.skipped : undefined}
        tabIndex={reachable ? 0 : -1}
        className={
          live === undefined
            ? "absolute inset-0 overflow-hidden bg-white text-left"
            : "pointer-events-none absolute inset-0 overflow-hidden bg-white text-left"
        }
        data-slide-entry={number}
        data-selected={selected || undefined}
        data-slide-skipped={skipped || undefined}
        {...hover}
      >
        <span
          className="pointer-events-none absolute top-0 left-0 block"
          style={{ width: card.width, height: card.height }}
          data-slide-thumb
        >
          {painted && live === undefined ? (
            <Thumb view={view} slide={card.id} width={card.width} assetUrl={assetUrl} />
          ) : null}
          {waiting && live === undefined ? (
            <SlidePaint
              nodes={[]}
              background={doom.slideBackground(view, card.id)}
              size={doom.deckOf(view).size}
              width={card.width}
              assetUrl={assetUrl}
              fontsPending
            />
          ) : null}
        </span>
        {skipped ? <SkippedSlide /> : null}
      </button>
      {live === undefined ? null : (
        <div className="absolute inset-0" data-grid-live>
          {live}
        </div>
      )}
      <span data-grid-overlay data-grid-front>
        <span aria-hidden="true" data-slide-number hidden={placement === "hidden"} {...hover}>
          {slideNumberLabel(card.index, skipped)}
        </span>
      </span>
      {addGap === null ? null : (
        <GridGapAdd
          number={number}
          width={card.width}
          height={card.height}
          gap={addGap}
          end={addEnd}
          reachable={reachable}
          onAdd={() => onAdd(card.index)}
        />
      )}
    </div>
  )
})
