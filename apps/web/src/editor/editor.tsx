import * as doom from "@airdesign/doom"
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type RefObject } from "react"
import { peekFirstRequest } from "@/lib/first-request"
import { replaceDeckAddress } from "@/lib/slide-address"
import { TemplateOverlays, templatePills, useTemplateMode, useTemplateStart } from "./template-overlays"
import { zoomRanges } from "@/editing/canvas-zoom"
import { HeadRow, HeadRule, PanelHead } from "./slide-list/editor-chrome"
import { ExportControl } from "@/export/export-control"
import { useExport, usePrintKeyHeld } from "@/export/export-flow"
import { ResizablePanel } from "./resizable-panel"
import { useKeptOpen, useKeptPanel, type ShownPanel } from "./kept-panel"
import { PanelToggle } from "./panel-toggle"
import { SlideSidebar } from "./slide-sidebar"
import { useCanvasRoom } from "./use-canvas-room"
import { useChangedState } from "./use-changed-state"
import { watchedValue } from "./watched"
import { useCompactEditor, useFingerPointer } from "./slide-list/screen-fit"
import { ZoomMenu } from "./zoom-menu"
import { idleRun } from "./actions-popover"
import { EditorToolbar } from "./editor-toolbar"
import { EditorToaster } from "./deck-session/index"
import { ThinNoticeView, type ThinNotice } from "./deck-session/index"
import { SlideScreenshots } from "@/editing/use-slide-screenshots"
import { usePresentKeys } from "@/present/present-keys"
import { cn } from "@/lib/class-names"
import type { Zoom } from "./canvas-gestures/canvas-view"
import { Roomed } from "./canvas-roomed"
import { SlidesZoomMenu } from "./slides-zoom-menu"
import { useAiraTabTitle } from "./use-aira-tab-title"
import { useAiraTarget } from "./use-aira-target"
import { AiraDeckPanel } from "@/aira/aira-deck-panel"
import { DesignPanel } from "./design-panel"
import { DoomCanvas, type CanvasCommands } from "./canvas"
import type { CaretWords } from "./text-edit"
import { EditorGrid, type GridCommands } from "./editor-grid"
import { GridLiveCanvas } from "./grid-live-canvas"
import { SlideNotes } from "./deck-session/index"
import { useGridShown } from "./grid-shown"
import { useViewOnly, ViewedSidebar, ViewedSlide, ViewOnlyMark } from "./view-only"
import { DeckPresentLayer, useDeckPresent } from "./deck-present"
import { PresentSplit } from "./present-menu"
import { Thumb } from "./deck-session/index"
import { typingPreview } from "./deck-session/index"
import { noSelection, type Selection } from "./deck-session/index"
import { useCurrentSlide } from "./use-current-slide"
import { useDoomSlice } from "@/lib/doom-slice"
import { useDeckAssetUrls, useDeckMeasure } from "./deck-slices"
import { OpeningPage } from "./opening-page"
import { useSlideStepKeys } from "./use-slide-step-keys"
import { useAgentSlide } from "./deck-session/index"
import { useLatestCallback } from "./use-latest-callback"
import { useSlideIds } from "./use-slide-ids"
import { useMediaFlush } from "./deck-session/index"
import { useGridHistoryKeys } from "./use-grid-history-keys"
import { addAfterKey, useSlideStrip } from "./slide-list/use-slide-strip"
import type { Tool } from "./use-canvas-pointer"
import { useDeckSize, useDoomDeck, type EditorClient, type OpenOptions } from "./deck-session/index"
import { useSaveNotice } from "@/editing/save-shown"
import { noticeShown } from "./notice-shown"
import { useRebuildNotice } from "./deck-session/index"
import { useEditingNow } from "./use-editing-now"
import { slideNumber } from "@/lib/slide-numbering"
import { deckName, renameDeck } from "./deck-session/index"
import type { EditorStart } from "./editor-start"

function Editing({
  client,
  id,
  start,
  measuring,
  shareLive,
}: {
  readonly client: EditorClient
  readonly id: string
  readonly start: EditorStart
  readonly measuring: RefObject<doom.Measure | null>
  readonly shareLive: boolean
}) {
  const { viewOnly, viewer } = useViewOnly(client, start.viewOnly)
  const saveNotice = useSaveNotice(client, start.save)
  const save = useMemo(() => ({ client, sample: start.save }), [client, start.save])
  const editingRuns = useEditingNow(client, Date.now)
  const slides = useSlideIds(client)
  const [slide, showSlide] = useCurrentSlide(slides)
  const measure = useDeckMeasure(client)
  useLayoutEffect(() => {
    measuring.current = measure
  })
  const rename = (name: string) => renameDeck(client, name)
  const [selection, setSelection] = useState<Selection>(noSelection)
  const [cropping, setCropping] = useState<doom.NodeId | null>(null)
  const [tool, setTool] = useState<Tool>(start.tool ?? "move")
  const [panel, setPanel] = useKeptPanel(id, start.panel ?? (start.fromAira === true ? "agent" : undefined))
  const [zoom, setZoom] = useState<Zoom>("fit")
  const [gridAsked, setGrid] = useState(start.grid !== undefined)
  const grid = gridAsked && !viewOnly
  const aira = useAiraTarget({ client, slides, slide, grid, layers: selection.ids })
  useEffect(() => {
    client.reportSelection(grid || slide === undefined ? undefined : { slide, ids: selection.ids })
  }, [client, grid, slide, selection.ids])
  const [leftGrid, setLeftGrid] = useState(false)
  const [gridShown, onGridShown] = useGridShown()
  const gridCommands = useRef<GridCommands | null>(null)
  const liveGrid = useRef(false)
  const returnLive = useRef(false)
  const gridBegin = useRef<(() => void) | null>(null)
  const [gridRun, setGridRun] = useState(idleRun)
  const onGridCommands = useCallback((next: GridCommands | null) => {
    gridCommands.current = next
  }, [])
  const closeGrid = () => {
    returnLive.current = liveGrid.current
    setGrid(false)
    setLeftGrid(true)
  }
  const onCanvasCommands = useCallback((next: CanvasCommands | null) => {
    commands.current = next ?? idle
  }, [])
  const onGridEditing = useCallback((live: boolean) => {
    liveGrid.current = live
  }, [])
  const onGridBegin = useCallback((begin: (() => void) | null) => {
    gridBegin.current = begin
  }, [])
  const compact = useCompactEditor()
  const finger = useFingerPointer()
  const [open, setOpen] = useKeptOpen(
    grid ? "grid" : "slides",
    compact && start.aira?.request === undefined && start.fromAira !== true,
  )
  const [airaWorking, setAiraWorking] = useChangedState(false)
  const toggleHeld = useRef(false)
  const openPanel = (next: boolean) => {
    toggleHeld.current = document.activeElement?.closest("[data-panel-toggle]") != null
    setOpen(next)
  }
  useLayoutEffect(() => {
    if (!toggleHeld.current) return
    toggleHeld.current = false
    document.querySelector<HTMLElement>("[data-panel-toggle]")?.focus({ preventScroll: true })
  }, [open])
  const [actionsOpen, setActionsOpen] = useState(false)
  const [toolbarHost] = useState(() => watchedValue<HTMLElement | null>(null))
  const idle: CanvasCommands = { zoomTo: setZoom, zoomSelection: null, linkWords: () => undefined }
  const commands = useRef<CanvasCommands>(idle)
  const [words, setWords] = useChangedState<CaretWords | null>(null)
  const presentButton = useRef<HTMLButtonElement>(null)
  const canvas = useCanvasRoom()
  const size = useDeckSize(client)
  const choose = (next: doom.NodeId) => {
    if (next !== slide) {
      setSelection(noSelection)
      aira.pickSlide(undefined)
    }
    showSlide(next)
  }
  const assets = useDeckAssetUrls(id, client)
  const typing = useMemo(typingPreview, [])
  const [textingOn, setTextingOn] = useChangedState<doom.NodeId | undefined>(undefined)
  useAgentSlide(client, grid || textingOn === slide || cropping !== null, choose)
  const onTyping = useCallback(
    (writes: readonly doom.Write[], on: doom.NodeId | undefined) => {
      typing.set(writes, on)
      setTextingOn(on)
    },
    [typing],
  )
  const strip = useSlideStrip({
    typing,
    measure,
    client,
    slides,
    current: slide,
    onCurrent: choose,
    assetUrl: assets.assetUrl,
  })
  const present = useDeckPresent(client, slides, strip.current, (at) => {
    const landed = slides[at]
    if (landed !== undefined) choose(landed)
    setTimeout(() => presentButton.current?.focus({ preventScroll: true }))
  })
  usePresentKeys(present.show === null, (from) => present.start(from === "first" ? 0 : strip.current))
  useGridHistoryKeys(grid, client)
  const chooseTarget = (id: doom.NodeId) => {
    choose(id)
    aira.pickSlide(id)
  }
  useSlideStepKeys({ slides, current: slide, paused: grid || selection.ids.length > 0, onCurrent: chooseTarget })
  const startPresent = useLatestCallback(present.start)
  const onAiraSlide = useLatestCallback((next: doom.NodeId) => {
    choose(next)
    if (grid) closeGrid()
  })
  const onLinkWords = useCallback((link: string | null) => commands.current.linkWords(link), [])
  const title = useDoomSlice(client, deckName)
  const finishAiraAway = useAiraTabTitle(title)
  const exporting = useExport(
    {
      name: title,
      live: client,
      slides,
      current: strip.current,
      skipped: strip.skipped,
      assetUrl: assets.assetUrl,
    },
    start.export,
  )
  usePrintKeyHeld()
  const mode = useTemplateMode(id, start)
  const pictureRefused = useMediaFlush(id)
  const rebuild = useRebuildNotice(client)
  const notice = noticeShown(saveNotice, exporting.failed) ?? rebuild.notice ?? pictureRefused
  const tryAgain = (failed: ThinNotice) => {
    if (failed === "block-edits-dropped") rebuild.dismiss()
    if (failed === "export-capacity") exporting.control.openDialog("export")
    if (failed === "export-failed" || failed === "export-fonts") exporting.tryAgain()
  }
  const panelHidden = !open || viewOnly
  const pickPanel = (next: ShownPanel) => {
    setPanel(next)
    if (!open) setOpen(true)
  }
  const slidesZoomMenu = (
    <SlidesZoomMenu canvas={canvas} zoom={zoom} size={size} selected={selection.ids.length > 0} commands={commands} />
  )
  const headActions = (
    <span className="flex items-center gap-1">
      {viewOnly ? (
        <ViewOnlyMark shown={viewer} />
      ) : (
        <PanelToggle open={open} working={airaWorking} onOpen={openPanel} />
      )}
      <PresentSplit ref={presentButton} deck={id} start={startPresent} at={strip.current} />
      <ExportControl flow={exporting} deck={id} live={shareLive} start={start} onMakeTemplate={mode.fromShare} />
    </span>
  )
  const gridZoomMenu = (
    <ZoomMenu
      range={zoomRanges.grid}
      zoom={gridShown.fit ? "fit" : gridShown.percent}
      percent={gridShown.percent}
      onZoom={(next) => gridCommands.current?.zoomTo(next)}
      {...(gridShown.selection ? { onSelection: () => gridCommands.current?.zoomSelection() } : {})}
    />
  )
  const templatePill = templatePills(mode, exporting)
  const canvasProps = {
    deck: id,
    assets,
    client,
    measure,
    editingRuns,
    selection,
    onSelection: setSelection,
    tool,
    onTool: setTool,
    panel,
    onPanel: pickPanel,
    onCommands: onCanvasCommands,
    actionsOpen,
    onActionsOpen: setActionsOpen,
    onExport: (format: "pdf" | "pptx") => exporting.control.openDialog("export", format),
    onTryAgain: tryAgain,
    onTyping,
    onWords: setWords,
    cropping,
    onCropping: setCropping,
    ...(start.shapes === undefined ? {} : { shapes: start.shapes }),
  }
  return (
    <div className="window-frame flex" data-editor-frame={id} inert={present.show !== null}>
      <EditorToaster />
      <SlideScreenshots client={client} assetUrl={assets.assetUrl} />
      {grid ? (
        <>
          <EditorGrid
            deck={id}
            strip={strip}
            onSlidePicks={aira.onGridPicks}
            onOpen={(index) => {
              const id = slides[index]
              if (id !== undefined) chooseTarget(id)
              closeGrid()
            }}
            hand={tool === "hand"}
            onHand={(hand) => setTool(hand ? "hand" : "move")}
            head={{
              title,
              save,
              canAdd: slides.length > 0,
              onAdd: () => strip.onAdd(),
              onSlides: closeGrid,
              onRename: rename,
            }}
            pill={templatePill(panelHidden ? "island" : "head")}
            right={
              panelHidden ? (
                <>
                  {gridZoomMenu}
                  <HeadRule />
                  {headActions}
                </>
              ) : undefined
            }
            bar={
              <EditorToolbar
                deck={id}
                tool={tool}
                onTool={(next) => {
                  setTool(next)
                  if (next !== "move" && next !== "hand") gridBegin.current?.()
                }}
                actionsOpen={actionsOpen}
                onActionsOpen={(open) => {
                  setActionsOpen(open)
                  if (open) gridBegin.current?.()
                }}
                run={gridRun}
                panel={panel}
                onPanel={pickPanel}
                {...(start.shapes === undefined ? {} : { shapes: start.shapes })}
                {...(finger ? { onHistory: (kind: "undo" | "redo") => client[kind]() } : {})}
              />
            }
            assetUrl={assets.assetUrl}
            onShown={onGridShown}
            onCommands={onGridCommands}
            selection={selection.ids}
            onSelection={setSelection}
            onEditing={onGridEditing}
            onBegin={onGridBegin}
            onRun={setGridRun}
            live={(shown, gridScale, card) => (
              <GridLiveCanvas {...canvasProps} slide={shown} scale={gridScale} card={card} />
            )}
            start={{ ...(start.grid ?? {}), editing: returnLive.current }}
          />
          <ThinNoticeView notice={notice} onTryAgain={tryAgain} />
        </>
      ) : (
        <>
          <div className="contents" onKeyDownCapture={viewOnly ? undefined : (event) => addAfterKey(event, strip)}>
            {viewOnly ? (
              <ViewedSidebar title={title} strip={strip} slides={slides} onSlide={choose} />
            ) : (
              <Roomed canvas={canvas} zoom={zoom} size={size}>
                {({ scale }) => (
                  <SlideSidebar
                    title={title}
                    strip={{
                      ...strip,
                      onSelect: (index) => {
                        const id = slides[index]
                        if (id !== undefined) chooseTarget(id)
                      },
                      onSelection: aira.onStripPicks,
                    }}
                    save={save}
                    onRename={rename}
                    onMakeTemplate={mode.offer}
                    arrived={leftGrid}
                    arrival={{ caught: client.caught, still: `${slide ?? ""} ${String(scale)}` }}
                    onGrid={() => {
                      if (!returnLive.current) setSelection(noSelection)
                      setGrid(true)
                    }}
                  />
                )}
              </Roomed>
            )}
          </div>
          <div className="relative flex min-w-0 flex-1 flex-col bg-canvas">
            {templatePill("head")}
            {panelHidden ? (
              <HeadRow>
                {viewOnly ? null : slidesZoomMenu}
                {viewOnly ? null : <HeadRule />}
                {headActions}
              </HeadRow>
            ) : null}
            <div ref={canvas.onCanvas} className="@container relative min-h-0 min-w-0 flex-1" data-editor-canvas>
              <TemplateOverlays mode={mode} exporting={exporting} />
              {slide === undefined ? null : (
                <Roomed canvas={canvas} zoom={zoom} size={size}>
                  {({ measured, room, fit, scale }) =>
                    measured.room === null ? null : viewOnly ? (
                      <ViewedSlide
                        client={client}
                        slide={slide}
                        slideNumber={slideNumber(strip.current)}
                        room={room}
                        canvas={measured}
                        assetUrl={assets.assetUrl}
                      />
                    ) : (
                      <DoomCanvas
                        {...canvasProps}
                        slide={slide}
                        slideNumber={slideNumber(strip.current)}
                        zoom={zoom}
                        scale={scale}
                        room={fit}
                        viewport={{ w: measured.width, h: measured.height }}
                        overlay={measured.overlay}
                        onZoom={setZoom}
                        toolbarHost={toolbarHost}
                        notice={notice}
                        {...(start.editing === undefined ? {} : { editing: start.editing })}
                      />
                    )
                  }
                </Roomed>
              )}
              <div
                ref={canvas.onOverlay}
                data-canvas-overlay
                className="pointer-events-none absolute inset-x-0 bottom-0 flex flex-col items-center pb-4"
              >
                {slide === undefined ? null : (
                  <Roomed canvas={canvas} zoom={zoom} size={size}>
                    {({ notes }) => <SlideNotes client={client} slide={slide} readOnly={viewOnly} width={notes} />}
                  </Roomed>
                )}
                <div ref={toolbarHost.set} className="flex w-full justify-center px-4" />
              </div>
            </div>
          </div>
        </>
      )}
      {viewOnly ? null : (
        <div className={panelHidden ? "hidden" : "contents"}>
          <ResizablePanel panel={panel} compact={compact}>
            <PanelHead>
              {panelHidden ? null : grid ? gridZoomMenu : slidesZoomMenu}
              {panelHidden ? null : headActions}
            </PanelHead>
            <div className={cn("flex min-h-0 flex-1 flex-col", panel === "agent" ? null : "hidden")}>
              <AiraDeckPanel
                deck={client}
                Slide={Thumb}
                target={aira.target}
                hasSlides={aira.hasSlides}
                assetUrl={assets.assetUrl}
                slides={slides}
                onSlide={onAiraSlide}
                onWorking={setAiraWorking}
                onFinishedAway={finishAiraAway}
                {...(start.aira === undefined ? {} : { start: start.aira })}
              />
            </div>
            {panel === "design" && slide !== undefined ? (
              <DesignPanel
                deck={id}
                client={client}
                slide={slide}
                slideNumber={slideNumber(strip.current)}
                selection={selection}
                onSelection={setSelection}
                words={words}
                onCrop={setCropping}
                onLinkWords={onLinkWords}
              />
            ) : null}
          </ResizablePanel>
        </div>
      )}
      <DeckPresentLayer
        present={present}
        title={title}
        client={client}
        slides={slides}
        size={size}
        assetUrl={assets.assetUrl}
      />
    </div>
  )
}

export function Editor({
  id,
  open = {},
  start = {},
}: {
  readonly id: string | null
  readonly open?: OpenOptions
  readonly start?: EditorStart
}) {
  const [request] = useState(() => (id === null ? peekFirstRequest() : undefined))
  const measuring = useRef<doom.Measure | null>(null)
  const opening = useDoomDeck(id, {
    ...(request === undefined ? {} : { source: "aira" }),
    arrived: (made) => replaceDeckAddress(window.history, window.location, made),
    measure: () => measuring.current,
    ...open,
  })
  const started = useTemplateStart(open.remote === undefined ? id : null, start, request)
  if (opening.status !== "ready") return <OpeningPage opening={opening} id={id} />
  return (
    <Editing
      client={opening.deck}
      id={opening.id}
      start={started}
      measuring={measuring}
      shareLive={open.remote === undefined}
    />
  )
}
