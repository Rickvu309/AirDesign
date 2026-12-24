import * as doom from "@airdesign/doom"
import { DoomSlide } from "@airdesign/render"
import { useEffect, useEffectEvent, useMemo, useRef, useState, type KeyboardEvent } from "react"
import { Button } from "@/components/ui/button"
import { slideNotesCopy } from "@/copy/slide-notes-copy"
import { assetsIn, useAssetUrls, type AssetSource } from "@/editing/use-asset-urls"
import { composing } from "@/lib/composing"
import type { SlideNote } from "./note-message"
import type { Review } from "./slide-notes"
import { useSlideArrival } from "./use-slide-arrival"

const lookOf = (view: doom.Doom, id: doom.NodeId) => ({
  ...view.nodes.get(id),
  rev: undefined,
  name: undefined,
  hand: undefined,
})

function resolved(value: unknown, theme: doom.Theme): unknown {
  if (typeof value !== "object" || value === null) return value
  if (Array.isArray(value)) return value.map((each) => resolved(each, theme))
  if ("var" in value) return doom.resolveColor(value as doom.Color, theme)
  return Object.fromEntries(Object.entries(value).map(([key, each]) => [key, resolved(each, theme)]))
}

function textLook(text: doom.Text | undefined, theme: doom.Theme): unknown {
  if (text === undefined || text.chars === "") return undefined
  const paras = text.paras.length === 0 ? [{}] : text.paras
  const style = theme.textStyles[text.style]
  return [
    doom.textLooks(text, theme),
    paras.some(({ list }) => list !== undefined) && doom.textLooks({ ...text, spans: [] }, theme),
    text.chars.split("\n").includes("") && style.size,
    paras.some(({ lineHeight }) => lineHeight === undefined) && style.lineHeight,
  ]
}

function themedLook(view: doom.Doom, id: doom.NodeId): unknown {
  const { theme } = doom.deckOf(view)
  const node = view.nodes.get(id)
  const shown = (paints: readonly doom.Paint[] | undefined) => paints?.filter((paint) => paint.visible !== false)
  const effects = doom.propOf(node, "effects")
  return [
    resolved(shown(doom.propOf(node, "fills")), theme),
    resolved(shown(doom.propOf(node, "strokes")), theme),
    resolved(typeof effects === "string" ? theme.effectStyles[effects] : effects, theme),
    textLook(doom.propOf(node, "text"), theme),
  ]
}

function samePaint(was: doom.Doom, now: doom.Doom, id: doom.NodeId): boolean {
  const node = was.nodes.get(id)
  if (doom.propOf(node, "hidden") === true || doom.propOf(node, "opacity") === 0) return true
  return (
    doom.sameValue(themedLook(was, id), themedLook(now, id)) &&
    (was.children.get(id) ?? []).every((child) => samePaint(was, now, child))
  )
}

const sameTheme = (was: doom.Doom, now: doom.Doom) => doom.sameValue(doom.deckOf(was).theme, doom.deckOf(now).theme)

function sameLayer(was: doom.Doom, now: doom.Doom, id: doom.NodeId): boolean {
  const children = was.children.get(id) ?? []
  return (
    doom.sameValue(lookOf(was, id), lookOf(now, id)) &&
    doom.sameValue(children, now.children.get(id) ?? []) &&
    children.every((child) => sameLayer(was, now, child))
  )
}

export const changed = ({ sent, layers }: Pick<SlideNote, "sent" | "layers">, view: doom.Doom) =>
  sent !== null &&
  !layers.every((id) => sameLayer(sent, view, id) && (sameTheme(sent, view) || samePaint(sent, view, id)))

export function AgentMarks({
  view,
  slide,
  layers,
  review: { reviewed, setReviewed },
  caught,
  choose,
}: {
  readonly view: doom.Doom
  readonly slide: doom.NodeId
  readonly layers: readonly doom.NodeId[]
  readonly review: Review
  readonly caught: () => doom.Rev
  readonly choose: (index: number) => void
}) {
  const glow = useRef<HTMLDivElement>(null)
  const [marked, setMarked] = useState(view)
  useSlideArrival(glow, marked, caught)
  const follow = useEffectEvent(() => {
    const slides = doom.slidesOf(view).map(({ id }) => id)
    const fresh = reviewed.notes.filter((note) => changed(note, view) && !changed(note, marked))
    const next = slides.findIndex((id) => fresh.some((note) => note.slide === id))
    const here = reviewed.follows === slide
    const elsewhere = reviewed.notes.some((note) => note.id === reviewed.open?.id && note.slide !== slide)
    if (elsewhere) setReviewed((was) => ({ ...was, open: null }))
    if (!here && reviewed.follows !== null) setReviewed((was) => ({ ...was, follows: null }))
    const following = here && reviewed.last === "sent" && reviewed.open === null && layers.length === 0
    if (!following || next < 0 || fresh.some((note) => note.slide === slide)) return setMarked(view)
    setReviewed((was) => ({ ...was, follows: slides[next]! }))
    choose(next)
  })
  useEffect(() => follow(), [view, slide])
  return <div ref={glow} aria-hidden="true" data-slide-glow className="pointer-events-none absolute inset-0" />
}

export function Before({
  deck,
  before,
  slide,
  width,
  assetUrl,
  source,
}: {
  readonly deck: string
  readonly before: doom.Doom
  readonly slide: doom.NodeId
  readonly width: number
  readonly assetUrl: (name: string) => string | undefined
  readonly source: AssetSource | undefined
}) {
  const gone = useMemo(() => {
    const at = before.nodes.get(slide)
    const nodes = [...(at === undefined ? [] : [at]), ...doom.descendantsOf(before, slide)]
    return { ...before, nodes: new Map(nodes.map((node) => [node.id, node])) }
  }, [before, slide])
  const kept = assetsIn(gone).every((asset) => assetUrl(asset) !== undefined)
  const own = useAssetUrls(deck, kept ? doom.emptyDoom : gone, source)
  return (
    <div inert aria-hidden="true" className="deck-view-before">
      <DoomSlide doom={before} slide={slide} width={width} assetUrl={(name) => assetUrl(name) ?? own.assetUrl(name)} />
      <span>{slideNotesCopy.before}</span>
    </div>
  )
}

const shortPress = 500

const clickAfterPress = 1000

export function SeeBefore({ shown, onShow }: { readonly shown: boolean; readonly onShow: (shown: boolean) => void }) {
  const press = useRef<{ readonly at: number; readonly staysAfter: boolean } | null>(null)
  const ended = useRef(Number.NEGATIVE_INFINITY)
  useEffect(() => () => onShow(false), [onShow])
  const start = (at: number) => {
    press.current = { at, staysAfter: !shown }
    onShow(true)
  }
  const end = (at: number) => {
    if (press.current === null) return
    onShow(press.current.staysAfter && at - press.current.at < shortPress)
    press.current = null
  }
  const drop = () => {
    if (press.current === null) return
    press.current = null
    onShow(false)
  }
  const onKey = (event: KeyboardEvent, act: (at: number) => void) => {
    if (composing(event) || (event.key !== " " && event.key !== "Enter")) return
    event.preventDefault()
    if (!event.repeat) act(event.timeStamp)
  }
  return (
    <span className="deck-view-hold">
      <Button
        variant="ghost"
        size="sm"
        aria-pressed={shown}
        onPointerDown={(event) => {
          if (event.button !== 0) return
          event.currentTarget.setPointerCapture(event.pointerId)
          start(event.timeStamp)
        }}
        onPointerUp={(event) => {
          end(event.timeStamp)
          ended.current = event.timeStamp
        }}
        onLostPointerCapture={drop}
        onKeyDown={(event) => onKey(event, start)}
        onKeyUp={(event) => onKey(event, end)}
        onClick={(event) => {
          const pressed = event.timeStamp - ended.current < clickAfterPress
          ended.current = Number.NEGATIVE_INFINITY
          if (!pressed) onShow(!shown)
        }}
        onBlur={() => {
          if (press.current !== null) press.current = { ...press.current, staysAfter: false }
          onShow(false)
        }}
        onContextMenu={(event) => event.preventDefault()}
      >
        {slideNotesCopy.seeBefore}
      </Button>
    </span>
  )
}
