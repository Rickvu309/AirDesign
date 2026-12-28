import * as doom from "@airdesign/doom"
import { SlidePaint, useDoomSlide } from "@airdesign/render"
import { type DragEvent, type MouseEvent, type PointerEvent, useEffect, useMemo, useRef, useState } from "react"
import { toast } from "@/components/ui/toast"
import { filmCopy } from "@/copy/film-copy"
import {
  apply,
  geometryOf,
  invert,
  type Matrix,
  type Placed,
  type Point,
  type SlideGeometry,
} from "@/editing/slide-geometry"
import { CanvasOverlay, type Preview, useCanvasPointer } from "../canvas-gestures/index"
import { kept, noSelection, type Selection, useCanvasView } from "../deck-session/index"
import { useDesignShown } from "../design-panel/index"
import { useFingerPointer, useLatestCallback } from "../slide-list/index"
import { TextHost, useTextSession } from "../text/index"
import { AskHere, askPlace, usePressed } from "./ask-here"
import { FilmParents } from "./film-parents"
import { OwnPlace } from "./own-place"
import {
  besides,
  chainsUnder,
  leftFrom,
  lessLayer,
  onlyLayer,
  type PictureSpot,
  placedGuide,
  spotOf,
  standingNow,
} from "./film-spots"
import { type AnyFilm, type LayersCut, readFilm, type ReadLayers } from "@/film-read/read-film"
import { placeAt } from "@/film-watch/film-time"
import type { FilmPlayer } from "@/film-watch/use-film-player"
import type { Hand } from "./film-edit"
import { wordsAt, wordsNow } from "./film-words"
import { ScreenAimed } from "./screen-aimed"
import { carriesPicture, screenUnder } from "./screen-under"
import { thingName } from "./thing-name"
import { placedByOthers } from "./thing-placed"
import { TouchKeys } from "./touch-keys"
import type { Format } from "./use-hand"
import { useStood } from "./use-stood"
import { besideWords, spokenIn, wordsFramed } from "./words-frame"

const nothing: SlideGeometry = { roots: [], byId: new Map() }
const author: doom.Author = { kind: "person", id: "preview" }
const nowhere = () => undefined
const keepsTyping = "[data-film-touch], [data-keeps-typing]"
const unmoved = { position: () => ({ x: 0, y: 0 }), moveTo: nowhere }

type Early =
  | { readonly event: PointerEvent<HTMLDivElement>; readonly held: boolean }
  | { readonly twice: MouseEvent<HTMLDivElement> }

export type Standing = {
  readonly left: readonly doom.NodeId[]
  readonly named: { readonly id: doom.NodeId; readonly name: string } | null
}

export function FilmTouch({
  deck,
  client,
  cut,
  film,
  player,
  trial,
  spot,
  selection,
  onSelection,
  onHold,
  onAsk,
  onFit,
  onStanding,
  format,
  aimed,
  onAim,
}: {
  readonly deck: string
  readonly client: Hand
  readonly cut: LayersCut
  readonly film: AnyFilm
  readonly player: FilmPlayer
  readonly trial: ReadLayers | null
  readonly spot: PictureSpot
  readonly selection: Selection
  readonly onSelection: (next: Selection) => void
  readonly onHold: (held: boolean) => void
  readonly onAsk: (() => void) | null
  readonly onFit: ((text: string) => void) | null
  readonly onStanding: (standing: Standing) => void
  readonly format: Format | null
  readonly aimed: doom.NodeId | null
  readonly onAim: (screen: doom.NodeId | null) => void
}) {
  const { slide } = cut
  const { view, slides } = useCanvasView(client, slide)
  const stage = useRef<HTMLDivElement>(null)
  const picture = useRef<HTMLDivElement>(null)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [hover, setHover] = useState<doom.NodeId | null>(null)
  const [pressed, onPressed] = usePressed()
  const [carried, setCarried] = useState(false)
  const finger = useFingerPointer()
  const { size, theme } = doom.deckOf(view)
  const scale = spot.width / size.w
  const resting = useDoomSlide(view, slide, 1)
  const rest = useMemo(() => (resting.nodes === null ? null : geometryOf(resting.nodes)), [resting.nodes])
  const { player: opened, playing, frame, scrub } = player
  const [typed, setTyped] = useState<doom.NodeId | null>(null)
  const stood = useStood({ player: opened, frame, playing }, film, rest, typed, preview !== null)
  const beat = stood === null ? 0 : placeAt(film, stood.frame).beats
  const said = useMemo(() => wordsAt(view, cut, beat), [view, cut, beat])
  const placed = useMemo(() => placedByOthers(view, cut, beat), [view, cut, beat])
  const text = useTextSession(client, said.view, resting.measure, slide)
  const { session } = text
  const typing = session?.node ?? null
  if (typing !== typed) setTyped(typing)
  const tuned = useDesignShown(client)
  const shown = useMemo(() => {
    const writes = [...(preview?.writes ?? []), ...tuned, ...text.preview]
    return writes.length === 0 ? view : doom.viewOf(view, [{ once: "preview", author, writes }])
  }, [view, preview, tuned, text.preview])
  const painted = useDoomSlide(shown, slide, 1)
  const geometry = useMemo(() => (painted.nodes === null ? nothing : geometryOf(painted.nodes)), [painted.nodes])
  const spoken = useMemo(
    () => spokenIn(geometry, said, slide, painted.measure),
    [geometry, said, slide, painted.measure],
  )
  const words = useMemo(() => wordsFramed(geometry, spoken), [geometry, spoken])
  const tried = useRef<AnyFilm["shots"][number]>(undefined)

  useEffect(() => {
    if (opened === null || trial === null) return
    const saved = film.shots.find(({ id }) => id === slide)
    if (shown === view && typed === null) {
      if (tried.current === saved) opened.try(null)
      tried.current = undefined
      return
    }
    const next = readFilm(shown, trial).cuts.find((each) => each.slide === slide)
    if (next === undefined || !("layers" in next.shot) || saved === undefined || !("layers" in saved)) return
    const shot = { ...next.shot, camera: saved.camera }
    tried.current = saved
    opened.try(typed === null ? shot : lessLayer(shot, typed))
  }, [opened, trial, film, shown, view, slide, typed])

  const scene = { stood, slide, size, geometry, placed }
  const alive = kept(selection, geometry)
  const seen = alive.ids.filter((id) => !leftFrom(scene, id))
  const current = seen.length === alive.ids.length ? alive : { ...alive, ids: seen }

  const nameNow = (id: doom.NodeId) => thingName(view, id, wordsNow(view, cut, id, beat))
  const [first] = current.ids
  const present: Standing = {
    left: alive.ids.filter((id) => !seen.includes(id)),
    named: first === undefined ? null : { id: first, name: nameNow(first) },
  }
  const told = stood === null ? null : JSON.stringify(present)
  useEffect(() => {
    if (told !== null) onStanding(JSON.parse(told) as Standing)
  }, [told, onStanding])

  const pictureAt = ({ x, y }: Point): Point => {
    const box = picture.current?.getBoundingClientRect()
    return box === undefined ? { x: 0, y: 0 } : { x: (x - box.left) / scale, y: (y - box.top) / scale }
  }
  const allUnder = (client: Point) => {
    const at = pictureAt(client)
    const reach = (finger ? 22 : 8) / scale
    return chainsUnder(
      scene,
      at,
      (id) => doom.lockedIn(view, id),
      (placed) => besideWords(placed, spoken, at, reach),
    )
  }
  const under = (client: Point): readonly Placed[] | null => allUnder(client)[0] ?? null
  const held = useRef<Matrix>(doom.identityMatrix)

  const leaveText = () => {
    text.finish()
    if (typed !== null) onSelection({ ids: [typed], inside: null })
  }
  const turns = useLatestCallback(text.turn)
  const starts = useLatestCallback(() => {
    if (typed === null) client.typing(null)
    else client.typing(said.said.get(typed) ?? { node: typed }, turns)
  })
  const moves = useLatestCallback((from: number) => {
    if (playing.get() || frame.get() !== from) leaveText()
  })
  useEffect(() => {
    starts()
    if (typed === null) return
    const from = frame.get()
    const stops = [frame.subscribe(() => moves(from)), playing.subscribe(() => moves(from))]
    return () => {
      for (const stop of stops) stop()
      client.typing(null)
    }
  }, [typed, client, frame, playing, starts, moves])

  const pointer = useCanvasPointer({
    stage,
    slideBox: picture,
    pan: unmoved,
    client,
    view,
    geometry: words,
    measure: painted.measure,
    selection: current,
    onSelection,
    scale,
    size,
    panning: false,
    tool: "move",
    texting: session !== null,
    onTextEnd: leaveText,
    onTextEdit: (id, at) => text.begin(id, { kind: "point", x: at.x, y: at.y }),
    onDraw: () => null,
    setPreview,
    setMarquee: nowhere,
    setHover,
    crop: null,
    onCrop: nowhere,
    onCropEnd: nowhere,
    slide,
    setFlight: nowhere,
    pointAt: (client) => apply(held.current, pictureAt(client)),
    chainUnder: under,
    deep: true,
  })

  const early = useRef<Early | null>(null)
  const settled = () => !playing.get() && stood?.frame === frame.get()
  const wait = (press: Early) => {
    if (playing.get()) scrub(frame.get())
    early.current = press
  }
  const letGo = () => {
    if (early.current !== null && "event" in early.current) early.current = { ...early.current, held: false }
  }

  const elsewhere = useLatestCallback(({ target }: Event) => {
    if (target instanceof Element && target.closest(keepsTyping) !== null) return
    format?.moveOn()
    early.current = null
    if (session !== null) leaveText()
  })
  useEffect(() => {
    window.addEventListener("pointerdown", elsewhere, { capture: true })
    const stop = playing.subscribe(() => {
      if (playing.get()) early.current = null
    })
    return () => {
      window.removeEventListener("pointerdown", elsewhere, { capture: true })
      stop()
    }
  }, [playing, elsewhere])

  function press(event: PointerEvent<HTMLDivElement>) {
    const at = { x: event.clientX, y: event.clientY }
    const inText = event.target instanceof Element && event.target.closest("[data-text-editor]") !== null
    if (inText) return
    format?.moveOn()
    if (session !== null) leaveText()
    if (!settled()) {
      wait({ event, held: true })
      return
    }
    const onGrip = event.target instanceof Element && event.target.closest("[data-grip]") !== null
    const last = onGrip ? current.ids[0] : under(at)?.at(-1)?.id
    if (last === undefined) {
      onSelection(noSelection)
      return
    }
    const where = spotOf(scene, last)
    if (where === null) return
    if (where.travels && current.ids.includes(last)) toast.refusal(filmCopy.touch.travels)
    if (where.travels) {
      onSelection({ ids: [last], inside: null })
      return
    }
    held.current = invert(onGrip ? where.picture : where.moves)
    pointer.down(event)
  }

  const caught = useLatestCallback(() => {
    if (early.current === null || !settled()) return
    const pressed = early.current
    early.current = null
    if ("event" in pressed && pressed.held) {
      press(pressed.event)
      return
    }
    const event = "twice" in pressed ? pressed.twice : pressed.event
    const last = under({ x: event.clientX, y: event.clientY })?.at(-1)?.id
    onSelection(last === undefined ? noSelection : { ids: [last], inside: null })
    if ("twice" in pressed) pointer.double(event)
  })
  useEffect(caught, [stood, caught])

  const aimAt = (event: DragEvent) => {
    if (!event.dataTransfer.types.includes("Files")) return
    setCarried(true)
    if (playing.get()) scrub(frame.get())
    const at = { x: event.clientX, y: event.clientY }
    onAim(carriesPicture(event.dataTransfer) ? screenUnder(view, allUnder(at)) : null)
  }

  useEffect(() => () => onAim(null), [onAim])

  const boxes = standingNow(scene, [
    ...current.ids,
    ...(hover === null ? [] : [hover]),
    ...(aimed === null ? [] : [aimed]),
    ...(typed === null ? [] : [typed]),
  ])
  const standing = wordsFramed(boxes, spoken, (id) => {
    const [was, now] = [view, shown].map((each) => doom.propOf(each.nodes.get(id), "box"))
    return { w: was?.w === now?.w, h: was?.h === now?.h }
  })
  const quiet = onAsk === null || session !== null || preview !== null || pressed
  const ask = quiet
    ? null
    : askPlace({
        things: current.ids.flatMap((id) => standing.byId.get(id) ?? []),
        others: besides(scene, current.ids),
        scale,
        picture: spot,
        finger,
      })
  const lead = preview === null || current.ids[0] === undefined ? null : spotOf(scene, current.ids[0])
  const over =
    preview === null || lead === null
      ? preview
      : {
          ...preview,
          guides: preview.guides.map((guide) =>
            placedGuide(guide, preview.kind === "move" ? lead.moves : lead.picture),
          ),
        }
  const typedSpot = typed === null ? null : spotOf(scene, typed)
  const [a, b, c, d, e, f] = typedSpot?.picture ?? doom.identityMatrix
  return (
    <div
      ref={stage}
      data-film-touch
      data-grid-edit={current.ids.length > 0 || session !== null ? "" : undefined}
      role="application"
      aria-label={filmCopy.touch.picture}
      className="absolute inset-0 touch-none overflow-hidden outline-none select-none"
      onPointerDown={(event) => {
        if (event.button === 0) onPressed()
        press(event)
      }}
      onPointerMove={pointer.move}
      onPointerUp={(event) => {
        letGo()
        pointer.up(event)
      }}
      onPointerCancel={() => {
        early.current = null
        pointer.cancel()
      }}
      onDoubleClick={(event) => {
        if (settled() || session !== null) pointer.double(event)
        else wait({ twice: event })
      }}
      onDragOver={aimAt}
      onDragLeave={(event) => {
        if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return
        setCarried(false)
        onAim(null)
      }}
      onDrop={() => setCarried(false)}
    >
      <div ref={picture} className="absolute" style={spot}>
        {session === null || painted.nodes === null ? null : (
          <div
            className="absolute top-0 left-0 origin-top-left"
            style={{ transform: `matrix(${[a, b, c, d, e * scale, f * scale].join(",")})` }}
          >
            <SlidePaint
              nodes={onlyLayer(painted.nodes, session.node)}
              background={[]}
              size={size}
              width={spot.width}
              iconsReady={painted.ready}
              host={{
                id: session.node,
                render: (node: doom.Resolved) => (
                  <TextHost deck={deck} slides={slides} node={node} theme={theme} api={text} onLeave={leaveText} />
                ),
              }}
            />
          </div>
        )}
        <CanvasOverlay
          view={shown}
          preview={over}
          flight={null}
          geometry={standing}
          selected={current.ids}
          hovered={hover}
          marquee={null}
          drawingText={false}
          covers={false}
          editing={session !== null}
          crop={null}
          cropUrl={undefined}
          scale={scale}
          size={size}
          finger={finger}
          sizes="pulled"
        />
        <ScreenAimed corners={aimed === null ? undefined : standing.byId.get(aimed)?.corners} scale={scale} />
        {ask === null || onAsk === null ? null : <AskHere at={ask} away={carried} onAsk={onAsk} />}
      </div>
      {session !== null ? null : (
        <FilmParents
          name={nameNow}
          geometry={geometry}
          ids={current.ids}
          spot={spot}
          onHover={setHover}
          onPick={(id) => {
            format?.moveOn()
            onSelection({ ids: [id], inside: null })
          }}
          onAsk={ask === null && !quiet ? onAsk : null}
        >
          {format === null ? null : (
            <OwnPlace format={format} slide={slide} ids={current.ids} name={nameNow} ask={onFit} />
          )}
        </FilmParents>
      )}
      {current.ids.length === 0 && session === null ? null : (
        <TouchKeys
          client={client}
          view={view}
          geometry={geometry}
          measure={resting.measure}
          selection={current}
          slide={slide}
          onSelection={onSelection}
          cancelDrag={pointer.cancelDrag}
          dragging={pointer.dragging}
          onHistory={text.turn}
          onEditText={(id) => text.begin(id, { kind: "all" })}
          travels={current.ids.some((id) => spotOf(scene, id)?.travels === true)}
          onHold={onHold}
        />
      )}
    </div>
  )
}
