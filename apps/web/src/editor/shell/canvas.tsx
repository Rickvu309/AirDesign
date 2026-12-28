import { orderKeyBetween, propOf } from "@airdesign/doom"
import * as doom from "@airdesign/doom"
import { deckLocale, useDoomSlide } from "@airdesign/render"
import { newTextSize, placedPictures } from "@airdesign/taste"
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react"
import type { Flight } from "../canvas-gestures/index"
import type { Preview } from "../canvas-gestures/index"
import type { ThinNotice } from "../deck-session/index"
import { CanvasStage } from "./canvas-stage"
import type { AssetUrls } from "@/editing/use-asset-urls"
import { useHeldFigures } from "@/editing/use-held-figures"
import { useDoomPictures } from "../deck-session/index"
import { cropModeWrites, croppedPaint } from "../canvas-gestures/index"
import { liveWrites, usePhotoShown } from "../photo-edit/index"
import { usePictureNatural } from "./use-picture-natural"
import { anchorOffset, type ZoomAnchor } from "./canvas-anchor"
import { useCanvasPinch } from "./canvas-pinch"
import { useLatestCallback } from "../slide-list/index"
import { useCanvasWheel } from "./use-canvas-wheel"
import { useTextAboveKeyboard } from "./keyboard-lift"
import { scaleOf, scaleToFill, steppedScale, type Size, type Zoom } from "../canvas-gestures/index"
import { kept, type Rect, type Selection } from "../deck-session/index"
import { aroundPlaced, apply, geometryOf, invert, type Point, type SlideGeometry } from "@/editing/slide-geometry"
import { linkedWords, useTextSession, type CaretWords } from "../text/index"
import type { Watched } from "@/lib/watched"
import { useCanvasKeys } from "../grid/index"
import { unpanned, useCanvasPan } from "../canvas-gestures/index"
import { useCanvasPointer, type DrawRequest, type Tool } from "../canvas-gestures/index"
import { idleRun } from "./actions-popover"
import type { CanvasCard, StoredLogo } from "../canvas-gestures/index"
import { drawIntent, iconIntent, iconSwapIntents, insertionTarget } from "../canvas-gestures/index"
import { intentWrites } from "../deck-session/index"
import type { RightPanel } from "./editor-toolbar"
import type { ShapesShown } from "./shape-tool"
import type { EditorClient } from "../deck-session/index"
import { useCanvasView } from "../deck-session/index"
import type { AiraTarget } from "@/aira/aira-target"
import type { EditingRuns } from "@/editing/use-editing-now"
import { canvasInset, type CanvasEdges, type ZoomKey } from "@/editing/canvas-zoom"

const author: doom.Author = { kind: "person", id: "preview" }
const emptyGeometry: SlideGeometry = { roots: [], byId: new Map() }

export type CanvasCommands = {
  zoomTo: (zoom: Zoom) => void
  zoomSelection: (() => void) | null
  linkWords: (link: string | null) => void
}

export type CanvasProps = {
  readonly deck: string
  readonly assets: AssetUrls
  readonly client: EditorClient
  readonly measure: doom.Measure | null
  readonly slide: doom.NodeId
  readonly editingRuns: EditingRuns
  readonly airaOn?: AiraTarget | undefined
  readonly selection: Selection
  readonly onSelection: (next: Selection) => void
  readonly tool: Tool
  readonly onTool: (tool: Tool) => void
  readonly panel: RightPanel
  readonly onPanel: (next: RightPanel) => void
  readonly zoom: Zoom
  readonly scale: number
  readonly room: Size
  readonly viewport: Size | null
  readonly edges: CanvasEdges
  readonly slideNumber: number
  readonly onZoom: (zoom: Zoom) => void
  readonly onCommands: (commands: CanvasCommands | null) => void
  readonly toolbarHost: Watched<HTMLElement | null> | null
  readonly actionsOpen: boolean
  readonly onActionsOpen: (open: boolean) => void
  readonly editing?: doom.NodeId
  readonly shapes?: ShapesShown
  readonly notice: ThinNotice | null
  readonly onTryAgain: (notice: ThinNotice) => void
  readonly onTyping?: (writes: readonly doom.Write[], slide: doom.NodeId | undefined) => void
  readonly onExport: (format: "pdf" | "pptx") => void
  readonly onWords?: (words: CaretWords | null) => void
  readonly cropping: doom.NodeId | null
  readonly onCropping: (id: doom.NodeId | null) => void
  readonly card?: CanvasCard
}

export function DoomCanvas(props: CanvasProps) {
  const { client, slide, selection, onSelection, tool, onTool, zoom, scale, room, edges } = props
  const { view, slides } = useCanvasView(client, slide)
  const stage = useRef<HTMLDivElement>(null)
  const slideBox = useRef<HTMLDivElement>(null)
  const [space, setSpace] = useState(false)
  const [preview, setPreview] = useState<Preview | null>(null)
  const [flight, setFlight] = useState<Flight | null>(null)
  const [marquee, setMarquee] = useState<Rect | null>(null)
  const [hover, setHover] = useState<doom.NodeId | null>(null)
  const { actionsOpen, onActionsOpen: setActionsOpen } = props
  const anchor = useRef<ZoomAnchor | null>(null)
  const unmeasured = useRef<{
    readonly next: Zoom
    readonly about?: { readonly clientX: number; readonly clientY: number } | undefined
    readonly point?: Point | undefined
  } | null>(null)

  const { size } = doom.deckOf(view)
  const viewport = props.viewport
  const content = {
    w: viewport === null ? size.w * scale : Math.max(viewport.w, size.w * scale + 2 * canvasInset.side),
    h:
      viewport === null
        ? size.h * scale
        : Math.max(viewport.h, size.h * scale + 2 * canvasInset.gap + edges.head + edges.overlay),
  }
  const pan = useCanvasPan(stage, viewport, content)
  const text = useTextSession(client, view, props.measure, slide)
  const editingFirst = useRef(props.editing)
  useEffect(() => {
    const node = editingFirst.current
    editingFirst.current = undefined
    if (node !== undefined) text.begin(node, { kind: "all" })
  }, [text])
  const { onTyping, onWords } = props
  const typedOn =
    text.session === null ? undefined : doom.slideOf(view, text.session.created?.parent.id ?? text.session.node)
  useEffect(() => onTyping?.(text.preview, typedOn), [onTyping, text.preview, typedOn])
  useEffect(
    () => () => {
      onTyping?.([], undefined)
      onWords?.(null)
    },
    [onTyping, onWords],
  )
  const session = text.session
  const words = session === null ? null : linkedWords(session.draft, session.anchor, session.focus)
  const caret = session === null || words === null ? null : { ...words, node: session.node }
  const caretKey = caret === null ? "" : JSON.stringify(caret)
  useEffect(() => onWords?.(caret), [onWords, caretKey])
  const photo = usePhotoShown(client)
  const shown = useMemo(() => {
    const photoWrites = liveWrites(view, photo)
    const edits = [
      ...(photoWrites.length === 0 ? [] : [{ once: "photo-preview", author, writes: photoWrites }]),
      ...(preview === null ? [] : [{ once: "preview", author, writes: preview.writes }]),
      ...(text.preview.length === 0 ? [] : [{ once: "text-preview", author, writes: text.preview }]),
    ]
    if (edits.length === 0) return view
    const shown = doom.viewOf(view, edits)
    deckLocale(shown, { before: view, writes: edits.flatMap((edit) => edit.writes) })
    return shown
  }, [view, preview, text.preview, photo])
  const painted = useDoomSlide(shown, slide, 1)
  const geometry = useMemo(() => (painted.nodes === null ? emptyGeometry : geometryOf(painted.nodes)), [painted.nodes])
  const current = kept(selection, geometry)
  const panning = space || tool === "hand"

  function zoomTo(next: Zoom, about?: { readonly clientX: number; readonly clientY: number }, point?: Point) {
    const element = stage.current
    const paper = slideBox.current
    if (
      element !== null &&
      viewport !== null &&
      (element.clientWidth !== viewport.w || element.clientHeight !== viewport.h)
    ) {
      unmeasured.current = { next, about, point }
      return
    }
    if (next === "fit") {
      anchor.current = null
      pan.moveTo(unpanned)
    } else if (element !== null && paper !== null) {
      const rect = element.getBoundingClientRect()
      const at =
        about !== undefined
          ? { x: about.clientX - rect.left, y: about.clientY - rect.top }
          : point !== undefined
            ? { x: canvasInset.side + room.w / 2, y: edges.head + canvasInset.gap + room.h / 2 }
            : { x: rect.width / 2, y: rect.height / 2 }
      const box = paper.getBoundingClientRect()
      const held = {
        point: point ?? { x: (rect.left + at.x - box.left) / scale, y: (rect.top + at.y - box.top) / scale },
        at,
      }
      if (scaleOf(next, room, size) === scale) pan.moveTo(anchorOffset(element, paper, held, scale, pan.position()))
      else anchor.current = held
    }
    props.onZoom(next)
  }

  useLayoutEffect(() => {
    const asked = unmeasured.current
    unmeasured.current = null
    if (asked !== null) zoomTo(asked.next, asked.about, asked.point)
  }, [viewport?.w, viewport?.h])

  useLayoutEffect(() => {
    const held = anchor.current
    const element = stage.current
    const paper = slideBox.current
    anchor.current = null
    if (held === null || element === null || paper === null) return
    pan.moveTo(anchorOffset(element, paper, held, scale, pan.position()))
  }, [scale])

  useCanvasWheel({ stage, viewport, scale, pan, zoomTo })

  const theme = doom.deckOf(shown).theme

  function leaveText() {
    const id = text.session?.node
    text.finish()
    if (id !== undefined) onSelection({ ids: [id], inside: null })
  }

  const drawn = useRef<doom.NodeId | null>(null)

  function slotIn(parent: doom.NodeId) {
    const siblings = view.children.get(parent) ?? []
    const last = siblings[siblings.length - 1]
    const lastAt = last === undefined ? null : (propOf(view.nodes.get(last), "parent")?.at ?? null)
    return { id: parent, at: orderKeyBetween(lastAt, null) }
  }

  function draw(request: DrawRequest): readonly doom.Write[] | null {
    const holder = request.chain?.filter((each) => view.nodes.get(each.id)?.type === "frame").at(-1)
    const parent = holder?.id ?? slide
    const local = (point: Point) => (holder === undefined ? point : apply(invert(holder.content), point))
    const from = local(request.from)
    const to = request.to === null ? null : local(request.to)
    if (tool === "text") {
      if (!request.commit) return null
      onTool("move")
      const style = theme.textStyles.body
      const typed = newTextSize(theme, size)
      const box =
        to === null
          ? {
              x: Math.round(from.x),
              y: Math.round(from.y),
              w: 24,
              h: Math.round((typed ?? style.size) * style.lineHeight),
            }
          : {
              x: Math.round(Math.min(from.x, to.x)),
              y: Math.round(Math.min(from.y, to.y)),
              w: Math.max(8, Math.round(Math.abs(to.x - from.x))),
              h: Math.max(8, Math.round(Math.abs(to.y - from.y))),
            }
      const created = {
        id: client.mint(),
        parent: slotIn(parent),
        box: { ...box, rotation: 0, flipH: false, flipV: false },
      }
      text.beginNew(created, to === null ? "widthAndHeight" : "fixed", typed)
      onSelection({ ids: [created.id], inside: null })
      return null
    }
    if (tool === "move" || tool === "hand") return null
    const id = (drawn.current ??= client.mint())
    const intent = drawIntent({ parent, kind: tool, from, to, square: request.shift, center: request.alt })
    const writes = intentWrites(view, [intent], { mint: () => id })?.writes ?? null
    if (!request.commit) return writes
    drawn.current = null
    onTool("move")
    if (writes !== null && client.push(writes).ok) onSelection({ ids: [id], inside: null })
    return null
  }

  const pictures = useDoomPictures({
    deck: props.deck,
    client,
    ...props.assets,
    slide,
    slideBox,
    scale,
    onPlaced: (id) => onSelection({ ids: [id], inside: null }),
  })
  const paintUrl = useHeldFigures(view, props.assets.paintUrl)

  const inserts = {
    icon(name: string) {
      const swapped = iconSwapIntents(view, current.ids, name)
      if (swapped !== null) {
        const made = intentWrites(view, swapped)
        if (made !== null) client.push(made.writes)
        return
      }
      const { parent, inside, anchor } = insertionTarget(view, { slide, size, geometry, selected: current.ids })
      const id = client.mint()
      const made = intentWrites(view, [iconIntent(view, parent, name, inside, anchor)], { mint: () => id })
      if (made !== null && client.push(made.writes).ok) onSelection({ ids: [id], inside: null })
    },
    picture(file: File, name?: string) {
      pictures.add(file, name)
    },
    stored(): readonly StoredLogo[] {
      return placedPictures(client.view())
        .filter((picture) => picture.name !== "")
        .map(({ asset, name }) => ({ asset, name, url: props.assets.thumbAt(0, size)(asset, { w: 0, h: 0 }) }))
    },
    reuse(asset: string, name: string) {
      pictures.reuse(asset, name)
    },
  }

  const latestInserts = useRef(inserts)
  useLayoutEffect(() => {
    latestInserts.current = inserts
  })
  const latestExport = useRef(props.onExport)
  useEffect(() => {
    latestExport.current = props.onExport
  })
  const run = useMemo(
    () => ({
      icon: (name: string) => latestInserts.current.icon(name),
      picture: (file: File, name?: string) => latestInserts.current.picture(file, name),
      stored: () => latestInserts.current.stored(),
      reuse: (asset: string, name: string) => latestInserts.current.reuse(asset, name),
      exportAs: (format: "pdf" | "pptx") => latestExport.current(format),
    }),
    [],
  )

  const { cropping, onCropping } = props
  const [lone] = current.ids
  const cropNode =
    cropping !== null && current.ids.length === 1 && lone === cropping && croppedPaint(view, cropping) !== null
      ? cropping
      : null
  useEffect(() => {
    if (cropping !== null && cropNode === null) onCropping(null)
  }, [cropping, cropNode, onCropping])
  const cropAsset = cropNode === null ? undefined : croppedPaint(view, cropNode)?.asset
  const cropUrl = cropAsset === undefined ? undefined : pictures.assetUrl(cropAsset)
  const natural = usePictureNatural(cropUrl)
  const crop = cropNode === null ? null : { node: cropNode, natural, turn: photo.turn }

  const startCrop = (id: doom.NodeId) => {
    client.push(cropModeWrites(view, id))
    onCropping(id)
  }

  const pointer = useCanvasPointer({
    stage,
    slideBox,
    pan,
    client,
    view,
    geometry,
    measure: painted.measure,
    selection: current,
    onSelection,
    scale,
    size,
    panning,
    tool,
    texting: text.session !== null,
    onTextEnd: leaveText,
    onTextEdit: (id, at) => text.begin(id, { kind: "point", x: at.x, y: at.y }),
    onDraw: draw,
    setPreview,
    setMarquee,
    setHover,
    crop,
    onCrop: startCrop,
    onCropEnd: () => onCropping(null),
    slide,
    setFlight,
    ...(props.card === undefined ? {} : { onBlank: props.card.onBlank }),
    ...(props.card?.pointAt === undefined ? {} : { pointAt: props.card.pointAt }),
    ...(props.card?.carry === undefined ? {} : { carry: props.card.carry }),
  })

  const beforeTouch = useRef(current)
  const pinch = useCanvasPinch({
    slideBox,
    scale,
    zoomTo,
    onStart: () => {
      pointer.cancelDrag()
      onSelection(beforeTouch.current)
    },
  })
  const pinches = props.card === undefined
  useTextAboveKeyboard({ editing: pinches ? (text.session?.node ?? null) : null, stage, pan })

  const wasText = useRef(false)
  useLayoutEffect(() => {
    const card = props.card
    if (card === undefined) return
    const texting = text.session !== null
    card.onMode(texting ? "text" : "elements")
    if (wasText.current && !texting) stage.current?.focus({ preventScroll: true })
    wasText.current = texting
  })
  useLayoutEffect(() => {
    const card = props.card
    if (card === undefined) return
    card.handoff.current = {
      down: (event) => pointer.down(event),
      editAt: (event) => pointer.double(event),
      cancel: () => pointer.cancelDrag(),
    }
    return () => {
      card.handoff.current = null
    }
  })
  useLayoutEffect(() => {
    const onRun = props.card?.onRun
    if (onRun === undefined) return
    onRun(run)
    return () => onRun(idleRun)
  }, [props.card?.onRun, run])

  function onZoomKey(key: ZoomKey) {
    if (props.card !== undefined) return
    if (key === "fit") zoomTo("fit")
    else if (key === "actual") zoomTo(1)
    else if (key === "in" || key === "out") zoomTo(steppedScale(scale, key === "in" ? 1 : -1))
    else {
      const frame = aroundPlaced(current.ids.flatMap((id) => geometry.byId.get(id) ?? []))
      if (frame === null) return
      zoomTo(scaleToFill(room, { w: frame.right - frame.left, h: frame.bottom - frame.top }), undefined, {
        x: (frame.left + frame.right) / 2,
        y: (frame.top + frame.bottom) / 2,
      })
    }
  }

  useCanvasKeys({
    client,
    view,
    geometry,
    measure: props.measure,
    selection: current,
    slide,
    onSelection,
    onTool,
    onZoom: onZoomKey,
    onSpace: setSpace,
    cancelDrag: pointer.cancelDrag,
    dragging: pointer.dragging,
    onEditText: (id) => text.begin(id, { kind: "all" }),
    onActions: () => setActionsOpen(!actionsOpen),
    cropping: cropNode !== null,
    onCropEnd: () => onCropping(null),
  })

  const zoomCommand = useLatestCallback((next: Zoom) => zoomTo(next))
  const zoomSelectionCommand = useLatestCallback(() => onZoomKey("selection"))
  const linkCommand = useLatestCallback((link: string | null) => text.link(link))
  const selected = current.ids.length > 0
  const { onCommands } = props
  useLayoutEffect(() => {
    onCommands({
      zoomTo: zoomCommand,
      zoomSelection: selected ? zoomSelectionCommand : null,
      linkWords: linkCommand,
    })
    return () => onCommands(null)
  }, [onCommands, selected, zoomCommand, zoomSelectionCommand, linkCommand])

  return (
    <CanvasStage
      placed={props.card !== undefined}
      stage={stage}
      slideBox={slideBox}
      zoom={zoom}
      deck={props.deck}
      ready={painted.ready}
      fontsReady={painted.fontsReady}
      panning={panning}
      scale={scale}
      size={size}
      content={content}
      panLayer={pan.layer}
      edges={edges}
      slideNumber={props.slideNumber}
      view={view}
      shown={shown}
      editingRuns={props.editingRuns}
      airaOn={props.airaOn}
      slide={slide}
      onPanel={props.onPanel}
      geometry={geometry}
      selected={current}
      onSelection={onSelection}
      client={client}
      nodes={painted.nodes ?? []}
      background={painted.background}
      assetUrl={paintUrl}
      session={text.session}
      text={text}
      slides={slides}
      theme={theme}
      onLeave={leaveText}
      caught={client.caught}
      preview={preview}
      flight={flight}
      hover={hover}
      marquee={marquee}
      crop={crop}
      cropUrl={cropUrl}
      onCrop={startCrop}
      onCropEnd={() => onCropping(null)}
      keepUrl={props.assets.keepUrl}
      onPointerDown={(event) => {
        if (event.pointerType === "touch" && event.isPrimary) beforeTouch.current = current
        if (!pinches || !pinch.down(event)) pointer.down(event)
      }}
      onPointerMove={(event) => {
        if (!pinches || !pinch.move(event)) pointer.move(event)
      }}
      onPointerUp={(event) => {
        if (!pinches || !pinch.up(event)) pointer.up(event)
      }}
      onPointerCancel={(event) => {
        if (!pinches || !pinch.up(event)) pointer.cancel()
      }}
      onDoubleClick={pointer.double}
      onDragOver={pictures.over}
      onDrop={pictures.drop}
      pictureNotice={pictures.notice}
      textRefused={text.refused}
      notice={props.notice}
      onTryAgain={props.onTryAgain}
      toolbarHost={props.toolbarHost}
      tool={tool}
      onTool={onTool}
      actionsOpen={actionsOpen}
      onActionsOpen={setActionsOpen}
      run={run}
      panel={props.panel}
      shapes={props.shapes}
    />
  )
}
