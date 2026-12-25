import { useId, type ReactNode } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { Skeleton } from "@/components/ui/skeleton"
import { makeOthers, makeSizes, makingSizes, pixelsOf, readyOf, readySizes, sizesCopy } from "@/copy/sizes-copy"
import { cn } from "@/lib/class-names"
import { placeGroups, type PlaceId, type Size } from "./ad-places"
import { SizeNote } from "./size-note"
import type { SizeRow } from "./size-rows"
import type { EverySize } from "./use-every-size"
import "./sizes.css"

const shapeSide = 26
const rowClass = "grid h-auto min-h-10 w-full grid-cols-[18px_30px_minmax(0,1fr)_auto] items-center gap-2.5 px-2 py-1.5"

function Shape({ size, on }: { readonly size: Size; readonly on: boolean }) {
  const scale = shapeSide / Math.max(size.w, size.h)
  return (
    <span aria-hidden="true" className="grid h-7 place-items-center">
      <span
        data-size-shape={on ? "on" : "off"}
        style={{ width: Math.max(5, size.w * scale), height: Math.max(5, size.h * scale) }}
      />
    </span>
  )
}

const nameOf = ({ place }: SizeRow) => (place === undefined ? sizesCopy.otherPlace : sizesCopy.place[place.id])

function PickRow({ row, on, onPick }: { readonly row: SizeRow; readonly on: boolean; readonly onPick: () => void }) {
  return (
    <Button
      type="button"
      variant="list-row"
      size="bare"
      role="checkbox"
      aria-checked={on}
      className={rowClass}
      onClick={onPick}
    >
      <span
        aria-hidden="true"
        className={cn(
          "grid size-4 place-items-center rounded border",
          on ? "border-primary-strong bg-primary-strong text-white" : "border-faint",
        )}
      >
        {on ? <EditorIcon name="check" size={11} strokeWidth={3} /> : null}
      </span>
      <Shape size={row.size} on={on} />
      <span className="font-medium">{nameOf(row)}</span>
      <span className="text-[length:var(--type-caption)] text-muted-foreground tabular-nums">{pixelsOf(row.size)}</span>
    </Button>
  )
}

function Mark({ state }: { readonly state: SizeRow["state"] }) {
  if (state === "ready")
    return (
      <span className="text-primary-strong">
        <EditorIcon name="check" size={14} strokeWidth={2.4} />
      </span>
    )
  return <span aria-hidden="true" data-size-mark={state} />
}

function MadeRow({
  row,
  sizes,
}: {
  readonly row: SizeRow
  readonly sizes: Pick<EverySize, "solo" | "onSolo" | "first">
}) {
  const { file, state } = row
  const opens = file !== undefined
  return (
    <Button
      type="button"
      variant="list-row"
      size="bare"
      disabled={!opens}
      aria-current={opens && sizes.solo === file.deck ? "true" : undefined}
      className={rowClass}
      onClick={() => opens && sizes.onSolo(file.deck)}
    >
      <span className="grid size-4 place-items-center">
        <Mark state={state} />
      </span>
      <Shape size={row.size} on={state === "ready" || state === "making"} />
      <span className="col-span-2 min-w-0">
        <span className="flex items-baseline justify-between gap-2.5">
          <span className="font-medium">{nameOf(row)}</span>
          <span className="text-[length:var(--type-caption)] whitespace-nowrap text-muted-foreground tabular-nums">
            {pixelsOf(row.size)}
          </span>
        </span>
        <span className="block truncate text-[length:var(--type-caption)] text-muted-foreground">
          {state === "ready" && file !== undefined ? (
            <SizeNote first={sizes.first} file={file} />
          ) : (
            sizesCopy.states[state === "open" || state === "ready" ? "waiting" : state]
          )}
        </span>
      </span>
    </Button>
  )
}

function Groups({
  rows,
  action,
  children,
}: {
  readonly rows: readonly SizeRow[]
  readonly action?: (rows: readonly SizeRow[]) => ReactNode
  readonly children: (row: SizeRow) => ReactNode
}) {
  const id = useId()
  const groups = [...placeGroups, "other" as const].flatMap((group) => {
    const held = rows.filter(({ place }) => (place?.group ?? "other") === group)
    return held.length === 0 ? [] : [{ group, held }]
  })
  return groups.map(({ group, held }) => (
    <div key={group} role="group" aria-labelledby={`${id}-${group}`}>
      <div className="flex h-10 items-end justify-between px-2 pb-1 text-[length:var(--type-caption)] text-muted-foreground">
        <span id={`${id}-${group}`}>{sizesCopy.groups[group]}</span>
        {held.length > 1 ? action?.(held) : null}
      </div>
      {held.map((row) => (
        <div key={row.key}>{children(row)}</div>
      ))}
    </div>
  ))
}

const idsOf = (rows: readonly SizeRow[]): readonly PlaceId[] => rows.flatMap(({ place }) => place?.id ?? [])

function Picking({ sizes }: { readonly sizes: EverySize }) {
  return (
    <Groups
      rows={sizes.rows.unmade}
      action={(rows) => {
        const ids = idsOf(rows)
        const every = ids.every((id) => sizes.picked.has(id))
        return (
          <Button type="button" variant="link" size="bare" onClick={() => sizes.onPickAll(ids, !every)}>
            <span className="text-[length:var(--type-caption)]">{every ? sizesCopy.clear : sizesCopy.selectAll}</span>
          </Button>
        )
      }}
    >
      {(row) =>
        row.place === undefined ? null : (
          <PickRow
            row={row}
            on={sizes.picked.has(row.place.id)}
            onPick={() => row.place !== undefined && sizes.onPick(row.place.id)}
          />
        )
      }
    </Groups>
  )
}

const footButton = "w-full justify-center"

function Foot({ sizes }: { readonly sizes: EverySize }) {
  const { made, unmade } = sizes.rows
  const ready = made.filter(({ state }) => state === "ready").length
  const small = "text-center text-[length:var(--type-caption)] text-pretty text-muted-foreground"
  if (sizes.phase === "pick")
    return (
      <>
        <Button
          type="button"
          variant="signature"
          size="dialog"
          className={footButton}
          disabled={sizes.wanted === 0 || sizes.busy}
          onClick={sizes.onMake}
        >
          {sizes.wanted === 0 ? sizesCopy.pickFirst : makeSizes(sizes.wanted)}
        </Button>
        {sizes.busy ? <p className={small}>{sizesCopy.busy}</p> : null}
      </>
    )
  if (sizes.phase === "making")
    return (
      <>
        {sizes.answering ? (
          <Button type="button" variant="signature" size="dialog" className={footButton} onClick={sizes.onAgent}>
            {sizesCopy.answer}
          </Button>
        ) : null}
        <Button type="button" variant="outline" size="dialog" className={footButton} onClick={sizes.onStop}>
          {sizesCopy.stop}
        </Button>
        <p className={small} role="status">
          {sizes.answering ? sizesCopy.question : sizes.started ? readyOf(ready, made.length) : sizesCopy.readingFirst}
        </p>
      </>
    )
  const left = made.length - ready
  return (
    <>
      {left > 0 ? (
        <Button
          type="button"
          variant="signature"
          size="dialog"
          className={footButton}
          disabled={sizes.busy}
          onClick={sizes.onFinish}
        >
          {ready === 0 ? makeSizes(left) : makeOthers(left)}
        </Button>
      ) : null}
      <a
        href="/all"
        className={cn(buttonVariants({ variant: left > 0 ? "outline" : "signature", size: "dialog" }), footButton)}
      >
        {sizesCopy.allFiles}
      </a>
      {unmade.length > 0 && left === 0 ? (
        <Button type="button" variant="outline" size="dialog" className={footButton} onClick={sizes.onChoose}>
          {sizesCopy.more}
        </Button>
      ) : null}
    </>
  )
}

function wordsFor(sizes: EverySize) {
  const { made } = sizes.rows
  if (sizes.phase === "pick") return { title: sizesCopy.button, body: sizesCopy.pickBody }
  if (sizes.phase === "making") return { title: makingSizes(made.length), body: sizesCopy.makingBody }
  const ready = made.filter(({ state }) => state === "ready").length
  if (ready < made.length)
    return { title: readyOf(ready, made.length), body: sizes.stopped ? sizesCopy.youStopped : sizesCopy.stoppedBody }
  return { title: readySizes(ready), body: sizesCopy.readyBody }
}

export function EverySizePanel({ sizes }: { readonly sizes: EverySize }) {
  const { title, body } = wordsFor(sizes)
  const heading = useId()
  return (
    <section aria-labelledby={heading} className="flex min-h-0 flex-1 flex-col" data-every-size-panel>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 px-4 pt-4 pb-1">
        <h2 id={heading} className="text-base leading-8 font-semibold tracking-tight">
          {title}
        </h2>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={sizesCopy.close}
          onClick={() => sizes.onOpen(false)}
        >
          <EditorIcon name="x" size={16} />
        </Button>
        <p className="col-span-full text-[length:var(--type-dense)] text-pretty text-muted-foreground">
          {body}{" "}
          {sizes.phase === "made" && sizes.cut && !sizes.stopped ? (
            <Button type="button" variant="link" size="bare" onClick={sizes.onAgent}>
              {sizesCopy.why}
            </Button>
          ) : null}
        </p>
      </div>
      {sizes.failed ? (
        <div className="flex flex-col items-start gap-3 px-4 pt-4 text-[length:var(--type-dense)]" role="alert">
          {sizesCopy.failed}
          <Button type="button" variant="outline" size="dense" onClick={sizes.onRetry}>
            {sizesCopy.retry}
          </Button>
        </div>
      ) : sizes.loading ? (
        <div className="flex flex-col gap-3 px-4 pt-6" aria-busy="true">
          {[0, 1, 2, 3, 4].map((key) => (
            <Skeleton key={key} tone="line" className="h-6 w-full" />
          ))}
          {sizes.busy ? (
            <p className="text-[length:var(--type-caption)] text-muted-foreground">{sizesCopy.busy}</p>
          ) : null}
        </div>
      ) : (
        <>
          <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3">
            {sizes.phase === "pick" ? (
              <Picking sizes={sizes} />
            ) : (
              <Groups rows={sizes.rows.made}>{(row) => <MadeRow row={row} sizes={sizes} />}</Groups>
            )}
          </div>
          <div className="flex flex-col gap-2 border-t border-line px-4 pt-3 pb-4">
            <Foot sizes={sizes} />
          </div>
        </>
      )}
    </section>
  )
}
