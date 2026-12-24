import { gestureFor } from "@/lib/gestures"
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react"
import { slideListCopy, slideSkipCopy } from "@/copy/slide-list-copy"
import { slideViewCopy } from "@/copy/slide-view-copy"
import type { SlideKey } from "./slide-keys"
import { SlideMenu, type SlideMenuSet } from "./slide-menu"
import { slidePress, type SlidePress } from "./slide-list-pick"
import { SkippedSlide } from "./skipped-slide"
import { cn } from "@/lib/class-names"
import { slideNumberLabel } from "@/lib/slide-numbering"
import { useOpenProduct } from "@/lib/open-product"

export function SlideItem({
  index,
  count = 0,
  active,
  picked = false,
  menuSet,
  reachable = true,
  skipped = false,
  markWidth,
  onSkip,
  onSelect,
  onChoose,
  onKeyDown,
  onPointerDown,
  children,
}: {
  index: number
  count?: number
  active: boolean
  picked?: boolean
  menuSet?: SlideMenuSet | undefined
  reachable?: boolean
  skipped?: boolean
  markWidth?: number
  onSkip?: ((skipped: boolean) => void) | undefined
  onSelect: (press: SlidePress) => void
  onChoose?: ((change: SlideKey) => void) | undefined
  onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void
  onPointerDown?: ((event: PointerEvent<HTMLButtonElement>) => void) | undefined
  children: ReactNode
}) {
  const product = useOpenProduct()
  const entry = useRef<HTMLButtonElement>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  const [menuMounted, setMenuMounted] = useState(false)
  const latest = useRef({ onSelect, onChoose, onSkip })
  useLayoutEffect(() => {
    latest.current = { onSelect, onChoose, onSkip }
  })
  const onMenuChoose = useCallback((change: SlideKey) => latest.current.onChoose?.(change), [])
  const onMenuSkip = useCallback((skipped: boolean) => latest.current.onSkip?.(skipped), [])
  const onMenuOpenChange = useCallback((next: boolean) => {
    setMenuOpen(next)
    if (next) latest.current.onSelect("menu")
    else if (entry.current?.isConnected) entry.current.focus()
  }, [])
  const look = cn(
    "flex w-fit items-start gap-2 rounded-[var(--shape-card)] py-1.5 pr-1.5 pl-2 select-none",
    active || picked ? "bg-[var(--row)]" : "hover:bg-black/4",
  )
  const number = (
    <span aria-hidden className="flex w-4 flex-col items-center gap-1.5 pt-0.5">
      <span data-slide-number className={cn("text-xs tabular-nums", active ? "font-medium text-index" : "text-quiet")}>
        {slideNumberLabel(index - 1, skipped)}
      </span>
    </span>
  )
  const openMenu = () => {
    onSelect("menu")
    setMenuMounted(true)
    setMenuOpen(true)
  }
  return (
    <div className="relative">
      <button
        ref={entry}
        type="button"
        aria-current={active ? "true" : undefined}
        aria-label={
          picked ? slideListCopy[product].selectedName(index, count) : slideViewCopy[product].slideName(index, count)
        }
        aria-description={skipped ? slideSkipCopy.skipped : undefined}
        data-slide-skipped={skipped || undefined}
        tabIndex={reachable ? 0 : -1}
        className={cn(look, "relative text-left")}
        data-stop={`slide:${String(index - 1)}`}
        data-slide-entry={index}
        data-slide-item
        data-selected={picked || undefined}
        onClick={(event) => onSelect(slidePress(event))}
        onContextMenu={
          onChoose === undefined
            ? undefined
            : (event) => {
                event.preventDefault()
                openMenu()
              }
        }
        onKeyDown={(event) => {
          if (onChoose !== undefined && gestureFor(event, "slides") === "slide-menu") {
            event.preventDefault()
            openMenu()
            return
          }
          onKeyDown?.(event)
        }}
        onPointerDown={onPointerDown}
      >
        {number}
        {children}
        {skipped ? <SkippedSlide width={markWidth} /> : null}
      </button>
      {onChoose === undefined || !menuMounted ? null : (
        <SlideMenu
          anchor={entry}
          index={index - 1}
          count={count}
          open={menuOpen}
          onOpenChange={onMenuOpenChange}
          onChoose={onMenuChoose}
          skipped={skipped}
          onSkip={onSkip === undefined ? undefined : onMenuSkip}
          set={menuSet}
        />
      )}
    </div>
  )
}
