import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react"
import { Button, buttonVariants } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { surfaceShadow } from "@/components/ui/shadows"
import { pixelsOf, sizesCopy } from "@/copy/sizes-copy"
import { BoxedThumbnail } from "@/decks/deck-thumbnail"
import { cn } from "@/lib/class-names"
import { composing } from "@/lib/composing"
import { sameSize, storyCover, places, type Size } from "./ad-places"
import { boardLayout, cameraFor, type Box } from "./board-layout"
import type { SizeFile, SizeRow } from "./size-rows"
import type { EverySize } from "./use-every-size"
import "./sizes.css"

const story = places[0]!.size
const room = { side: 36, foot: 72, plain: 36, label: 14 }

type Frame = {
  readonly key: string
  readonly name: string
  readonly size: Size
  readonly file: Pick<SizeFile, "deck" | "name" | "doom"> | undefined
  readonly look: SizeRow["state"] | "first" | "picked"
  readonly press: (() => void) | undefined
  readonly pressed?: boolean
}

function framesOf(sizes: EverySize, firstName: string): readonly Frame[] {
  const { rows, first, phase, picked } = sizes
  const rowName = ({ place }: SizeRow) => (place === undefined ? sizesCopy.otherPlace : sizesCopy.place[place.id])
  const made = rows.made.map((row): Frame => {
    const { file } = row
    return {
      key: row.key,
      name: rowName(row),
      size: row.size,
      file,
      look: row.state,
      press: file === undefined ? undefined : () => sizes.onSolo(file.deck),
    }
  })
  const open =
    phase === "pick"
      ? rows.unmade.flatMap((row): Frame[] => {
          const { place } = row
          if (place === undefined) return []
          const pressed = picked.has(place.id)
          const look = pressed ? ("picked" as const) : ("open" as const)
          return [
            {
              key: row.key,
              name: rowName(row),
              size: row.size,
              file: undefined,
              look,
              pressed,
              press: () => sizes.onPick(place.id),
            },
          ]
        })
      : []
  return [
    {
      key: "first",
      name: sizesCopy.first,
      size: first.size,
      file: { ...first, name: firstName },
      look: "first",
      press: () => sizes.onSolo(first.deck),
    },
    ...made,
    ...open,
  ]
}

function wholePixels({ w, h }: Box) {
  const width = Math.ceil(w)
  return { width, height: ((width + 0.01) * h) / w }
}

function Cover() {
  const across = (pixels: number) => `${String((pixels / story.w) * 100)}%`
  const down = (pixels: number) => `${String((pixels / story.h) * 100)}%`
  const { top, right, bottom, left } = storyCover
  return (
    <span data-app-cover className="absolute inset-0">
      <span className="absolute inset-x-0 top-0" style={{ height: down(top) }} />
      <span className="absolute inset-x-0 bottom-0" style={{ height: down(bottom) }} />
      <span className="absolute left-0" style={{ top: down(top), bottom: down(bottom), width: across(left) }} />
      <span className="absolute right-0" style={{ top: down(top), bottom: down(bottom), width: across(right) }} />
      <b data-size-label="inside">{sizesCopy.covered}</b>
    </span>
  )
}

function FrameView({
  frame,
  box,
  hidden,
  covered,
  labelled,
}: {
  readonly frame: Frame
  readonly box: Box
  readonly hidden: boolean
  readonly covered: boolean
  readonly labelled: "full" | "name"
}) {
  const { file, look, press } = frame
  const name = `${frame.name}, ${pixelsOf(frame.size)}`
  return (
    <Button
      type="button"
      variant="slide-card"
      size="bare"
      data-size-frame={look}
      aria-label={name}
      aria-pressed={frame.pressed}
      disabled={press === undefined}
      inert={hidden}
      data-hidden={hidden ? "" : undefined}
      style={{ left: box.x, top: box.y, width: box.w, height: box.h }}
      onClick={press}
    >
      <b data-size-label aria-hidden="true">
        {labelled === "full" ? (
          <>
            {frame.name} <span>{pixelsOf(frame.size)}</span>
          </>
        ) : (
          frame.name
        )}
      </b>
      <span data-size-paper>
        {file === undefined ? null : (
          <span data-size-art>
            <BoxedThumbnail deck={file.deck} rev={file.doom.rev} name={file.name} {...wholePixels(box)} />
          </span>
        )}
        {covered ? <Cover /> : null}
      </span>
    </Button>
  )
}

export function EverySizeBoard({ sizes, title }: { readonly sizes: EverySize; readonly title: string }) {
  const frame = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState<Size>({ w: 0, h: 0 })
  const [covering, setCovering] = useState(false)
  useLayoutEffect(() => {
    const shown = frame.current
    if (shown === null) return
    const measure = () => setBox({ w: shown.clientWidth, h: shown.clientHeight })
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(shown)
    return () => observer.disconnect()
  }, [])
  const { solo, onSolo, onOpen } = sizes
  useEffect(() => {
    function left(event: KeyboardEvent) {
      if (composing(event) || event.key !== "Escape" || event.defaultPrevented) return
      event.preventDefault()
      if (solo === undefined) onOpen(false)
      else onSolo(undefined)
    }
    window.addEventListener("keydown", left)
    return () => window.removeEventListener("keydown", left)
  }, [solo, onSolo, onOpen])

  const ready = !sizes.loading && !sizes.failed
  const frames = ready ? framesOf(sizes, title) : []
  const { boxes, size } = boardLayout(
    frames.map(({ key, size }) => ({
      key,
      size,
      place: key === "first" ? "first" : places.find(({ id }) => id === key)?.id,
    })),
  )
  const chosen = solo === undefined ? undefined : frames.find(({ file }) => file?.deck === solo)
  const target = (chosen && boxes.get(chosen.key)) ?? { x: 0, y: -room.label, w: size.w, h: size.h + room.label }
  const camera = cameraFor(box, target, { side: room.side, foot: chosen === undefined ? room.plain : room.foot })
  const isStory = chosen !== undefined && chosen.look !== "first" && sameSize(chosen.size, story)
  const working = sizes.phase === "making"
  return (
    <div ref={frame} data-size-board className="absolute inset-0 overflow-hidden bg-canvas">
      {box.w === 0 ? null : (
        <div
          data-size-camera
          style={
            {
              width: size.w,
              height: size.h,
              "--board-scale": camera.scale,
              transform: `translate(${String(camera.x)}px, ${String(camera.y)}px) scale(${String(camera.scale)})`,
            } as CSSProperties
          }
        >
          {[...boxes].map(([key, at]) => {
            const each = frames.find((frame) => frame.key === key)
            return each === undefined ? null : (
              <FrameView
                key={key}
                frame={each}
                box={at}
                hidden={chosen !== undefined && chosen !== each}
                covered={covering && isStory && chosen === each}
                labelled={at.w * camera.scale > 190 ? "full" : "name"}
              />
            )
          })}
        </div>
      )}
      {chosen === undefined ? null : (
        <div
          className={cn(
            "absolute bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-xl bg-white p-1.5 whitespace-nowrap",
            surfaceShadow,
          )}
        >
          <Button type="button" variant="ghost" size="dense" onClick={() => onSolo(undefined)}>
            <EditorIcon name="chevl" size={14} />
            {sizesCopy.allSizes}
          </Button>
          {isStory ? (
            <Button
              type="button"
              variant="view-switch"
              size="dense"
              aria-pressed={covering}
              onClick={() => setCovering(!covering)}
            >
              {sizesCopy.cover}
            </Button>
          ) : null}
          {chosen.look === "first" ? (
            <Button type="button" variant="ghost" size="dense" onClick={() => onOpen(false)}>
              {sizesCopy.editFirst}
            </Button>
          ) : (
            <a
              href={`/s/${chosen.file?.deck ?? ""}`}
              {...(working ? { target: "_blank", rel: "noreferrer" } : {})}
              className={cn(buttonVariants({ variant: "ghost", size: "dense" }))}
            >
              {sizesCopy.edit}
            </a>
          )}
        </div>
      )}
    </div>
  )
}
