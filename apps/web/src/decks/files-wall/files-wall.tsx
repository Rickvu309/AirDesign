import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { useChristmas } from "@/christmas/season"
import { productCopy } from "@/copy/product-copy"
import { cn } from "@/lib/class-names"
import { startCarrying } from "./carry"
import "./files-wall.css"
import { useReached } from "./reached"
import { belowRow, labelSize, rowsOf } from "./rows"
import type { Runner } from "./runner"
import { still } from "./spring-loop"
import { TitleField, type TitleReading } from "./title-field"
import { createWall, type Placing, type Wall } from "./wall"

type Preview = (box: { readonly width: number; readonly height: number }) => ReactNode
type WallSheet = { readonly deck: string; readonly ratio: number; readonly preview: Preview }
export type WallFile = {
  readonly deck: string
  readonly name: string
  readonly found?: readonly [number, number] | undefined
  readonly edited: { readonly long: string; readonly short: string }
  readonly href: string
  readonly ratio: number
  readonly starred: boolean
  readonly mark?: ((id: string) => ReactNode) | undefined
  readonly preview: Preview
  readonly actions?: ReactNode
  readonly under?: readonly WallSheet[] | undefined
}

type Boxed = { readonly file: WallFile; readonly width: number; readonly height: number }
type Watching = { readonly wall: Wall; runner: Runner | undefined }

const windowHeight = () => (typeof window === "undefined" ? 800 : window.innerHeight)
const guessedWidth = 1070

function onScreen(article: Element) {
  const { top, bottom } = article.getBoundingClientRect()
  return bottom > 0 && top < windowHeight()
}

export function FilesWall({
  files,
  query,
  narrow,
  empty,
  renaming,
  onRenaming,
  onRename,
  readName,
  onDrop,
}: {
  readonly files: readonly WallFile[]
  readonly query: string
  readonly narrow: boolean
  readonly empty?: ReactNode
  readonly renaming?: string | undefined
  readonly onRenaming?: ((deck: string | undefined) => void) | undefined
  readonly onRename?: ((deck: string, name: string) => void) | undefined
  readonly readName: (deck: string, text: string) => TitleReading
  readonly onDrop: (deck: string, drop: "trash" | "starred") => Promise<void> | void
}) {
  const root = useRef<HTMLElement>(null)
  const watching = useRef<Watching>(undefined)
  const [room, setRoom] = useState({ width: 0, height: windowHeight() })
  const [leaving, setLeaving] = useState<readonly Boxed[]>([])
  const searching = query.trim() !== ""
  const width = room.width || guessedWidth
  const rows = useMemo(
    () => rowsOf(files, ({ ratio }) => ratio, { width, height: room.height, narrow }, searching),
    [files, width, room.height, narrow, searching],
  )
  const boxes = rows.flatMap(({ items, height }) => items.map((file) => ({ file, height, width: height * file.ratio })))
  const first = new Set<string>()
  let top = 0
  for (const { items, height } of rows) {
    if (top >= room.height) break
    for (const { deck } of items) first.add(deck)
    top += height + belowRow
  }
  const shown = boxes.map(({ file }) => file.deck).join(" ")
  const [last, setLast] = useState({ shown, boxes })
  if (last.shown !== shown) {
    const kept = new Set(files.map(({ deck }) => deck))
    const before = new Set(leaving.map(({ file }) => file.deck))
    const left = still() ? [] : last.boxes.filter(({ file }) => !kept.has(file.deck) && !before.has(file.deck))
    setLast({ shown, boxes })
    setLeaving([...leaving.filter(({ file }) => !kept.has(file.deck)), ...left])
  }
  const placed = useRef({ query, narrow, width: 0, any: false })
  const { dressing } = useChristmas()
  const costume = useMemo(() => dressing?.makeCostume(), [dressing])
  const latest = useRef({ onDrop, costume })
  useLayoutEffect(() => {
    latest.current = { onDrop, costume }
    watching.current?.runner?.dress(costume)
  })

  useLayoutEffect(() => {
    const element = root.current
    if (element === null) return
    const wall = createWall(element, {
      onGone: (deck) => setLeaving((each) => each.filter(({ file }) => file.deck !== deck)),
      onDrop: (deck, drop) => latest.current.onDrop(deck, drop),
    })
    const held: Watching = { wall, runner: undefined }
    watching.current = held
    const measure = () => {
      const next = { width: element.clientWidth, height: windowHeight() }
      setRoom((now) => (now.width === next.width && now.height === next.height ? now : next))
    }
    measure()
    const watcher = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(measure)
    watcher?.observe(element)
    const scrolled = () => {
      wall.scrolled()
      held.runner?.scrolled()
    }
    window.addEventListener("scroll", scrolled, { passive: true })
    window.addEventListener("resize", measure)
    const hover = (event: PointerEvent) => {
      if (event.pointerType === "touch" || document.documentElement.hasAttribute("data-file-carried")) return
      if (wall.lifted()?.article.querySelector("[aria-expanded='true']")) return
      wall.lift(event.type === "pointerleave" ? undefined : wall.tileAt(event.target))
    }
    element.addEventListener("pointermove", hover)
    element.addEventListener("pointerleave", hover)
    const letGo = startCarrying(wall, () => held.runner)
    let open = true
    void import("./runner")
      .then(({ startRunner }) => {
        if (!open) return
        const home = document.querySelector("[data-decks-sidebar] a[href='/aira'] [data-sidebar-icon]")
        held.runner = startRunner(wall, home)
        held.runner?.dress(latest.current.costume)
      })
      .catch(() => undefined)
    return () => {
      open = false
      window.removeEventListener("scroll", scrolled)
      window.removeEventListener("resize", measure)
      element.removeEventListener("pointermove", hover)
      element.removeEventListener("pointerleave", hover)
      watcher?.disconnect()
      letGo()
      held.runner?.close()
      wall.close()
      watching.current = undefined
      placed.current = { ...placed.current, any: false }
    }
  }, [])

  const names = files.map(({ name }) => name).join("\n")
  useLayoutEffect(() => {
    const before = placed.current
    const how: Placing = !before.any
      ? "start"
      : before.query !== query
        ? "search"
        : before.width !== width || before.narrow !== narrow
          ? "resize"
          : "change"
    placed.current = { query, narrow, width, any: files.length > 0 || before.any }
    const link = document.activeElement
    const focused = how === "change" && link?.matches("[data-wall-open]") ? link.closest("article") : null
    const sawIt = focused !== null && onScreen(focused)
    watching.current?.wall.place(
      rows.map(({ items, height }) => ({
        height,
        items: items.map(({ deck, ratio }) => ({ deck, height, width: height * ratio })),
      })),
      width,
      narrow,
      how,
    )
    if (sawIt && !onScreen(focused))
      focused.scrollIntoView({ block: "center", behavior: still() ? "instant" : "smooth" })
  }, [rows, names, query, width, narrow, files.length])

  const stars = files.filter(({ starred }) => starred).length
  const starsBefore = useRef(stars)
  useEffect(() => {
    if (stars > starsBefore.current && !searching) watching.current?.runner?.cheer()
    starsBefore.current = stars
  }, [stars, searching])

  const drawn = [...boxes.map((box) => ({ ...box, gone: false })), ...leaving.map((box) => ({ ...box, gone: true }))]
  return (
    <div data-files-wall data-narrow={narrow ? "" : undefined}>
      <section ref={root} data-wall-room>
        {drawn.map(({ file, width: wide, height, gone }) => (
          <WallTile
            key={file.deck}
            file={file}
            width={wide}
            height={height}
            gone={gone}
            first={first.has(file.deck)}
            editing={!gone && renaming === file.deck}
            onEdit={onRename === undefined ? undefined : () => onRenaming?.(file.deck)}
            readName={(text) => readName(file.deck, text)}
            onTyped={(field) => watching.current?.runner?.typed(field)}
            onNamed={(name) => {
              onRenaming?.(undefined)
              if (name === undefined || name === file.name) return
              onRename?.(file.deck, name)
              watching.current?.runner?.renamed(file.deck)
            }}
          />
        ))}
      </section>
      {files.length === 0 ? empty : null}
    </div>
  )
}

function WallSheetView({ sheet, width, height }: { sheet: WallSheet; width: number; height: number }) {
  const wide = Math.min(width * 0.72, height * 0.94 * sheet.ratio)
  const box = { width: wide, height: wide / sheet.ratio }
  return (
    <div data-wall-sheet aria-hidden="true" style={box}>
      {sheet.preview(box)}
    </div>
  )
}

function WallTile({
  file,
  width,
  height,
  gone,
  first,
  editing,
  onEdit,
  onTyped,
  onNamed,
  readName,
}: {
  readonly file: WallFile
  readonly width: number
  readonly height: number
  readonly gone: boolean
  readonly first: boolean
  readonly editing: boolean
  readonly onEdit: (() => void) | undefined
  readonly onTyped: (field: HTMLInputElement) => void
  readonly onNamed: (name: string | undefined) => void
  readonly readName: (text: string) => TitleReading
}) {
  const title = useId()
  const marked = useId()
  const edited = useId()
  const open = useRef<HTMLAnchorElement>(null)
  const article = useRef<HTMLElement>(null)
  const [reached, reach] = useReached(article)
  const filled = first || reached
  const size = labelSize(width)
  const [from, to] = file.found ?? [0, 0]
  return (
    <article
      ref={article}
      onFocus={reach}
      data-deck={file.deck}
      data-renaming={editing ? "" : undefined}
      inert={gone}
      aria-hidden={gone || undefined}
    >
      <div data-wall-art style={{ width, height }}>
        <div data-wall-paper className="size-full overflow-hidden bg-line">
          {filled ? file.preview({ width, height }) : null}
        </div>
        <a
          ref={open}
          href={file.href}
          draggable={false}
          data-wall-open
          aria-labelledby={title}
          aria-describedby={cn(file.mark && marked, file.under && edited) || undefined}
          className="absolute inset-0"
          onKeyDown={(event) => {
            if (event.key !== "F2" || onEdit === undefined) return
            event.preventDefault()
            onEdit()
          }}
        >
          {filled
            ? file.under?.map((sheet) => <WallSheetView key={sheet.deck} sheet={sheet} width={width} height={height} />)
            : null}
        </a>
        {file.actions === undefined || !filled ? null : <div data-wall-actions>{file.actions}</div>}
      </div>
      <div data-wall-label data-size={size} style={{ width }}>
        {editing ? (
          <TitleField
            name={file.name}
            read={readName}
            onTyped={onTyped}
            onDone={(name, back) => {
              onNamed(name)
              if (back) window.setTimeout(() => open.current?.focus({ preventScroll: true }), 0)
            }}
          />
        ) : null}
        <h2 id={title} title={file.name} hidden={editing} onDoubleClick={onEdit}>
          {to > from ? (
            <>
              <span className="font-normal text-muted-foreground">{file.name.slice(0, from)}</span>
              {file.name.slice(from, to)}
              <span className="font-normal text-muted-foreground">{file.name.slice(to)}</span>
            </>
          ) : (
            file.name
          )}
        </h2>
        <div className={cn("flex items-center gap-1 text-muted-foreground", editing && "hidden")}>
          {file.mark?.(marked)}
          <p id={edited}>
            {file.starred ? <span aria-hidden="true">★ </span> : null}
            {file.starred && file.actions === undefined ? (
              <span className="sr-only">{productCopy.starred} </span>
            ) : null}
            {size === "wide" ? file.edited.long : file.edited.short}
          </p>
        </div>
      </div>
    </article>
  )
}
