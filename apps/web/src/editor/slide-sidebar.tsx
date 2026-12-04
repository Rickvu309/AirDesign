import { SlideItem } from "@/editor/slide-list-item"
import { Filmstrip } from "@airdesign/render"
import { gestureFor } from "@/lib/gestures"
import { slideNumber } from "@/lib/slide-numbering"
import type { NodeId } from "@airdesign/doom"
import type { GridMoveSide } from "@/editor/grid-move"
import {
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type ReactNode,
} from "react"
import { Announcer, type Announcement } from "@/components/ui/announcer"
import { Button } from "@/components/ui/button"
import { slideListCopy } from "@/copy/slide-list-copy"
import { EditorIcon } from "@/components/ui/editor-icons"
import { hairlineShadow, surfaceShadow } from "@/components/ui/shadows"
import { SidebarHead } from "@/editor/editor-chrome"
import { slideKey, type SlideKey } from "@/editor/slide-keys"
import type { SaveStatus } from "@/editing/save-shown"
import { slideChangeAllowed } from "@/editor/slide-menu"
import { NewSlideMenu } from "@/editor/new-slide-menu"
import type { LayoutChoice } from "@/editing/slide-layout"
import type { LayoutPictureSource } from "@/editor/layout-pictures"
import { cn } from "@/lib/class-names"
import { useSlideListDrag } from "@/editor/use-slide-list-drag"
import { useSlideListSet } from "@/editor/use-slide-list-set"
import { useThumbArrival, type StripArrival } from "@/editor/agent-arrival"
import { useCompactEditor } from "@/editor/screen-fit"

export const slideThumbWidth = 197
const compactThumbWidth = 86

export function thumbSize(compact: boolean, wideHeight: number): { width: number; height: number } {
  const width = compact ? compactThumbWidth : slideThumbWidth
  return { width, height: Math.round((wideHeight * width) / slideThumbWidth) }
}

function keepInView(list: HTMLElement, entry: HTMLElement) {
  const room = list.getBoundingClientRect()
  const box = entry.getBoundingClientRect()
  if (box.top < room.top) list.scrollTop -= room.top - box.top
  else if (box.bottom > room.bottom) list.scrollTop += box.bottom - room.bottom
}

const thumbCard = cn("slide-thumb block shrink-0 overflow-hidden rounded-xs bg-white", hairlineShadow)

export type SetChange = { readonly picked: readonly string[]; readonly order: readonly string[] }

export type SlideStrip = {
  readonly count: number
  readonly slideIds: readonly NodeId[]
  readonly current: number
  readonly skipped?: readonly boolean[]
  readonly onSkip?: (indices: readonly number[], skipped: boolean) => void
  readonly onSelection?: (indices: readonly number[]) => void
  readonly onSelect: (index: number) => void
  readonly onAdd?: (layoutPart?: string, after?: number, side?: "same" | "new") => void
  readonly layouts?: readonly LayoutChoice[]
  readonly layoutPictures?: LayoutPictureSource
  readonly onClone?: (index: number) => void
  readonly onRemove?: (index: number) => void
  readonly onChangeSet?: (change: "clone" | "remove", indices: readonly number[]) => SetChange | null
  readonly onMoveMany?: (held: readonly number[], at: number) => void
  readonly onMoveGroups?: (held: readonly number[], at: number, side: GridMoveSide) => boolean
  readonly onMove?: (from: number, to: number) => void
  readonly say?: { current: (text: string) => void }
  readonly thumbHeight: number
  readonly thumb: (index: number, width: number) => ReactNode
}

export function useSlideSay(say: SlideStrip["say"], announce: (text: string) => void) {
  useLayoutEffect(() => {
    if (say === undefined) return
    say.current = announce
    return () => {
      say.current = () => undefined
    }
  }, [say, announce])
}

export function SlideSidebar({
  title,
  strip,
  onRename,
  onMakeTemplate,
  onTrash,
  save = null,
  layers = null,
  onSlideSelection,
  arrived = false,
  arrival,
  onGrid,
}: {
  title: string
  strip: SlideStrip
  onMakeTemplate?: (() => void) | undefined
  onTrash?: () => void
  onRename?: (name: string) => void
  save?: SaveStatus | null
  layers?: ReactNode
  onSlideSelection?: (count: number) => void
  arrived?: boolean
  arrival?: StripArrival
  onGrid?: () => void
}) {
  return (
    <aside className="flex h-full w-62 shrink-0 flex-col border-r border-line bg-white max-xl:w-34" data-editor-sidebar>
      <SidebarHead
        title={title}
        homeHref="/"
        save={save}
        {...(onGrid === undefined ? {} : { onGrid })}
        {...(onRename === undefined ? {} : { onRename })}
        {...(onMakeTemplate === undefined ? {} : { onMakeTemplate })}
        {...(onTrash === undefined ? {} : { onTrash })}
      />
      <DeckStrip strip={strip} onSlideSelection={onSlideSelection} arrived={arrived} arrival={arrival} />
      {layers}
    </aside>
  )
}

const stops = "[data-slide-item]"

function stopsOf(list: HTMLElement): HTMLElement[] {
  return [...list.querySelectorAll<HTMLElement>(stops)]
}

function rovedTo(key: string, count: number, at: number): number {
  if (key === "ArrowDown") return Math.min(at + 1, count - 1)
  if (key === "ArrowUp") return Math.max(at - 1, 0)
  return key === "Home" ? 0 : count - 1
}

function movesWithHistory(event: KeyboardEvent): boolean {
  const gesture = gestureFor(event.nativeEvent, "editor")
  return gesture === "undo" || gesture === "redo"
}

function onListKey(event: KeyboardEvent<HTMLDivElement>, strip: SlideStrip, drop: () => void) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return
  const all = stopsOf(event.currentTarget)
  const at = all.findIndex((each) => each === document.activeElement)
  if (at === -1) return
  event.preventDefault()
  event.stopPropagation()
  drop()
  const target = all[rovedTo(event.key, all.length, at)]
  target?.focus()
  const entry = target?.getAttribute("data-slide-entry")
  if (entry !== null && entry !== undefined) strip.onSelect(Number(entry) - 1)
}

function DeckStrip({
  strip,
  onSlideSelection,
  arrived,
  arrival,
}: {
  strip: SlideStrip
  onSlideSelection: ((count: number) => void) | undefined
  arrived: boolean
  arrival: StripArrival | undefined
}) {
  const list = useRef<HTMLDivElement>(null)
  const thumb = thumbSize(useCompactEditor(), strip.thumbHeight)
  useThumbArrival(list, arrival)
  useLayoutEffect(() => {
    if (!arrived || (document.activeElement !== null && document.activeElement !== document.body)) return
    list.current?.querySelector<HTMLElement>('[data-slide-entry][aria-current="true"]')?.focus()
  }, [arrived])
  const following = useRef(false)
  const { current, count } = strip
  useLayoutEffect(() => {
    const shown = list.current
    const entry = shown?.querySelector<HTMLElement>(`[data-slide-entry="${current + 1}"]`)
    if (shown !== null && shown !== undefined && entry !== null && entry !== undefined) keepInView(shown, entry)
  }, [current])
  const canAdd = count > 0 && strip.onAdd !== undefined
  useLayoutEffect(() => {
    if (!following.current) return
    const next = list.current?.querySelector<HTMLElement>(`[data-slide-entry="${current + 1}"]`)
    if (next === null || next === undefined) return
    following.current = false
    if (next !== document.activeElement) next.focus()
  }, [current, count])
  const [stop, setStop] = useState<string | null>(null)
  const [message, setMessage] = useState<Announcement | null>(null)
  const announce = useCallback(
    (text: string) => setMessage((held) => ({ text, odd: held === null ? false : !held.odd })),
    [],
  )
  useSlideSay(strip.say, announce)
  const { held, press, moveSlides, inSet, setChange, menuSet, drop } = useSlideListSet(strip, {
    following,
    list,
    announce,
    onSlideSelection,
  })
  const { onPointerDown, onClickCapture } = useSlideListDrag(
    list,
    strip.slideIds,
    (index) => (inSet(index) && strip.onMoveMany !== undefined ? held : [index]),
    (drop) => {
      following.current = true
      if (drop.held.length > 1) return moveSlides(drop.held, drop.at)
      announce(slideListCopy.moved(slideNumber(drop.grabbed), slideNumber(drop.place)))
      strip.onMove?.(drop.grabbed, drop.place)
    },
  )
  const item = (index: number) => (
    <SlideItem
      key={strip.slideIds[index] ?? index}
      index={slideNumber(index)}
      count={strip.count}
      active={index === strip.current}
      picked={inSet(index)}
      menuSet={inSet(index) ? menuSet : undefined}
      skipped={strip.skipped?.[index] === true}
      markWidth={thumb.width}
      onSkip={
        strip.onSkip === undefined ? undefined : (skipped) => strip.onSkip?.(inSet(index) ? held : [index], skipped)
      }
      reachable={reachable === `slide:${String(index)}`}
      onSelect={(how) => press(index, how)}
      onKeyDown={(event) => onSlideKey(strip, index, event, announce, setChange(index))}
      onChoose={
        !changesSlides(strip)
          ? undefined
          : (change) => {
              following.current = true
              const onSet = setChange(index)
              if (onSet === null) runSlideChange(strip, index, change, announce)
              else onSet(change)
            }
      }
      onPointerDown={strip.onMove === undefined ? undefined : (event) => onPointerDown(index, event)}
    >
      <span className="relative block shrink-0">
        <Filmstrip
          className={thumbCard}
          height={thumb.height}
          paint={() => strip.thumb(index, thumb.width)}
          width={thumb.width}
        />
        <span
          aria-hidden="true"
          data-thumb-arrival={strip.slideIds[index]}
          className="pointer-events-none absolute inset-0"
        />
      </span>
    </SlideItem>
  )
  const stopAt = stop === null ? -1 : strip.slideIds.findIndex((id) => id === stop)
  const reachable = `slide:${String(stopAt === -1 ? strip.current : stopAt)}`
  const listProps = {
    ref: list,
    role: "group",
    "aria-label": slideListCopy.listName,
    "data-slide-list": true,
    onFocus: (event: FocusEvent<HTMLDivElement>) => {
      const at = Number(event.target.getAttribute("data-stop")?.split(":")[1])
      setStop(strip.slideIds[at] ?? null)
    },
    onKeyDown: (event: KeyboardEvent<HTMLDivElement>) => onListKey(event, strip, drop),
    onKeyDownCapture: (event: KeyboardEvent<HTMLDivElement>) => {
      if (slideKey(event) !== null || movesWithHistory(event)) following.current = true
    },
    onClickCapture,
    onBlur: (event: FocusEvent<HTMLDivElement>) => {
      if (event.relatedTarget !== null && !event.currentTarget.contains(event.relatedTarget)) following.current = false
    },
  }
  return (
    <>
      {strip.onAdd === undefined ? null : (
        <div className="flex px-3 pb-2 max-xl:px-2">
          <div className={cn("flex h-7 flex-1 items-center rounded-lg bg-white", surfaceShadow)}>
            <NewSlideMenu
              layouts={canAdd ? (strip.layouts ?? []) : []}
              source={strip.layoutPictures}
              onChoose={(part) => {
                strip.onAdd?.(part)
              }}
            />
            <span className="block h-7 w-px bg-[var(--field-edge)]" />
            <Button
              type="button"
              variant="ghost"
              className="h-7 w-8 rounded-l-none rounded-r-lg px-0 text-foreground hover:bg-black/4 active:translate-y-0"
              aria-label="Add slide"
              disabled={!canAdd}
              onClick={() => {
                following.current = true
                strip.onAdd?.()
              }}
            >
              <EditorIcon name="plus" size={15} />
            </Button>
          </div>
        </div>
      )}
      <Announcer message={message} />
      <div {...listProps} className="flex flex-1 flex-col gap-1 overflow-y-auto px-1.5 py-1">
        {Array.from({ length: strip.count }, (_, index) => item(index))}
      </div>
    </>
  )
}

const changesSlides = (strip: SlideStrip) =>
  [strip.onAdd, strip.onClone, strip.onRemove, strip.onMove, strip.onSkip, strip.onChangeSet].some(
    (handler) => handler !== undefined,
  )

function runSlideChange(strip: SlideStrip, index: number, change: SlideKey, announce: (text: string) => void): void {
  if (!slideChangeAllowed(change, index, strip.count)) return
  const number = slideNumber(index)
  if (change === "remove") strip.onRemove?.(index)
  if (change === "clone") strip.onClone?.(index)
  if (strip.onMove === undefined) return
  if (change === "up") {
    strip.onMove(index, index - 1)
    announce(slideListCopy.moved(number, number - 1))
  }
  if (change === "down") {
    strip.onMove(index, index + 1)
    announce(slideListCopy.moved(number, number + 1))
  }
}

function onSlideKey(
  strip: SlideStrip,
  index: number,
  event: KeyboardEvent<HTMLButtonElement>,
  announce: (text: string) => void,
  onSet: ((change: SlideKey) => void) | null,
): void {
  const change = slideKey(event)
  if (change === null) return
  event.preventDefault()
  if (onSet === null) runSlideChange(strip, index, change, announce)
  else onSet(change)
}
