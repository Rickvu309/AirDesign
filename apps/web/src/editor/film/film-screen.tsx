import * as doom from "@airdesign/doom"
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react"
import { leaveWithSignOut } from "@/account/sign-out"
import { ActionPill } from "@/components/ui/action-pill"
import { Announcer } from "@/components/ui/announcer"
import { StatusPill } from "@/components/ui/status-pill"
import { cn } from "@/lib/class-names"
import { filmCopy } from "@/copy/film-copy"
import { useSaveNotice } from "@/editing/save-shown"
import { SlideScreenshots } from "@/editing/use-slide-screenshots"
import { useEditingNow } from "@/editing/use-editing-now"
import { ShareControl } from "@/export/share-control"
import type { AiraNow, AiraRemote } from "@/aira/aira-remote"
import { useDoomSlice } from "@/lib/doom-slice"
import { useNewerReload } from "@/lib/newer-build"
import {
  deckName,
  type EditorClient,
  EditorToaster,
  noSelection,
  type Selection,
  type ThinNotice,
  ThinNoticeView,
} from "../deck-session/index"
import { DesignPanel } from "../design-panel/index"
import { useGridHistoryKeys } from "../grid/index"
import {
  type EditorStart,
  PanelSwitch,
  PanelToggle,
  ResizablePanel,
  useAiraTabTitle,
  useAiraTarget,
  useChangedState,
  useKeptOpen,
  useKeptPanel,
} from "../shell/index"
import { musicWrites } from "../film-sound/index"
import { useCompactEditor, useLatestCallback } from "../slide-list/index"
import { useViewOnly } from "../viewer/index"
import { byHand, FilmTouch } from "../film-touch/index"
import { FilmShapeControl, useFilmShape, useNewShape } from "../film-shape/index"
import { ExportControl } from "./export-control"
import { materialIn } from "./film-photos"
import { FilmAira } from "./film-aira"
import { FilmHead } from "./film-head"
import { FilmStage } from "./film-stage"
import { FilmStart } from "./film-start"
import { groundOf } from "@/film-watch/shot-ground"
import { takesFor, withTake } from "./film-takes"
import { TakesView } from "./takes-view"
import { shotAt } from "@/film-watch/film-time"
import { type FilmDraft, FilmTimeline } from "./film-timeline"
import { lengthWrites, shotWrites } from "./film-writes"
import { barHeight, type FilmTool, IdeaTray, trayHeight } from "./idea-tray"
import { type AnyFilm, type FilmCut, filmOf, isPhotoCut, type PhotoCut, readFilm } from "@/film-read/read-film"
import { useFilmKeys } from "./use-film-keys"
import { useFilmName } from "./use-film-name"
import { useFilmPhotos } from "./use-film-photos"
import { filmMedia } from "@/film-read/film-media"
import { FilmTrouble, Told } from "@/film-watch/film-told"
import { useFilmPlayer } from "@/film-watch/use-film-player"
import { useFilmRead } from "@/film-watch/use-film-read"
import { useLostTypefaces } from "./use-lost-typefaces"
import { usePhotoDrop } from "./use-photo-drop"
import { useShownShots } from "./use-shown-shots"
import { useShotChanges } from "./use-shot-changes"
import { useShotMenu } from "./use-shot-menu"
import { useShotMove } from "./use-shot-move"
import { onceAsked } from "./once-asked"
import { placeNear } from "./shot-order"
import { shotSheet } from "./shot-sheet"

const nothingPicked: { readonly slide: doom.NodeId | undefined; readonly selection: Selection } = {
  slide: undefined,
  selection: noSelection,
}

function drafted(film: AnyFilm, draft: FilmDraft): AnyFilm {
  const [first, ...rest] = film.shots
  const lasts = (shot: AnyFilm["shots"][number]) => (shot.id === draft.slide ? { ...shot, beats: draft.beats } : shot)
  return { ...film, shots: [lasts(first), ...rest.map(lasts)] }
}

const stillThere = (draft: FilmDraft, cuts: readonly FilmCut[]) => cuts.some(({ slide }) => slide === draft.slide)

export function FilmScreen({
  client,
  id,
  start,
  shareLive,
  now = Date.now,
}: {
  readonly client: EditorClient
  readonly id: string
  readonly start: EditorStart
  readonly shareLive: boolean
  readonly now?: () => number
}) {
  const { viewOnly, viewer } = useViewOnly(client, start.viewOnly)
  const shape = useFilmShape(client)
  const { seen } = shape
  const { read, layers, trial, opening, failed, retry } = useFilmRead(client, seen)
  const hand = useMemo(() => byHand(client, trial), [client, trial])
  const film = useMemo(() => (opening || failed ? null : filmOf(read)), [read, opening, failed])
  const [held, setDraft] = useState<FilmDraft | null>(null)
  const draft = held !== null && !viewOnly && stillThere(held, read.cuts) ? held : null
  if (held !== null && draft === null) setDraft(null)
  const shown = useMemo(() => (film === null || draft === null ? film : drafted(film, draft)), [film, draft])
  const files = useMemo(() => filmMedia(id), [id])
  const player = useFilmPlayer(files, shown)
  useGridHistoryKeys(!viewOnly, client)
  useEffect(leaveWithSignOut, [])
  const saved = useSaveNotice(client, start.save)
  const name = useDoomSlice(client, deckName)
  const [exporting, setExporting] = useState(false)
  const { said, say, move, change } = useShotChanges({ client, cuts: read.cuts, layers, seen, land: player.land })
  const moving = useShotMove((slide, beat) => {
    const from = read.cuts.findIndex((cut) => cut.slide === slide)
    if (from !== -1)
      move(
        from,
        placeNear(
          read.cuts.map(({ shot }) => shot.beats),
          from,
          beat,
        ),
      )
  })
  const shotMenu = useShotMenu(read.cuts, change)
  const push = (writes: readonly doom.Write[]) => {
    if (writes.length > 0) client.push(writes)
  }
  const current = useSyncExternalStore(player.frame.subscribe, () =>
    shown === null ? 0 : shotAt(shown, player.frame.get()),
  )
  const cut = read.cuts[current]
  const photoCut = cut !== undefined && isPhotoCut(cut) ? cut : undefined
  const thingIn = (of: PhotoCut | undefined) => materialIn(read.wide, of?.kept.actors[0]?.cast)
  const thing = thingIn(photoCut)
  const { player: drawer } = player
  const asSaved = draft === null && (player.trouble === null || player.trouble === "silent")
  const capture = useMemo(
    () =>
      drawer === null || !asSaved || shape.other !== null
        ? null
        : (view: doom.Doom, slide: doom.NodeId) => shotSheet(drawer, filmOf(readFilm(view, layers)), slide),
    [drawer, asSaved, layers, shape.other],
  )
  const typefaces = useLostTypefaces(client, { read, opening, seen })
  const lostTypeface = typefaces.lost.length === 0 ? null : filmCopy.lostTypeface(typefaces.lost)
  const lost = player.trouble === "browser" || player.trouble === "closed"
  const target = viewOnly || lost || photoCut === undefined ? null : { cut: photoCut, thing }
  const [tool, setTool] = useState<FilmTool | null>(null)
  const [asked, setAsked] = useState<{ readonly slide: doom.NodeId; readonly again: number } | null>(null)
  const again = asked?.again ?? 0
  const watched = tool === "takes" ? read.cuts.findIndex(({ slide }) => slide === asked?.slide) : -1
  const compared = read.cuts.slice(watched, watched + 1).find(isPhotoCut)
  const comparedThing = thingIn(compared)
  const comparing = target === null || compared === undefined || comparedThing === undefined ? null : compared
  const missing = tool === "takes" ? comparing === null : tool !== "photos" && thing === undefined
  const open = target === null || missing ? null : tool
  const comparedShot = compared?.kept
  const takes = useMemo(
    () =>
      comparedShot === undefined || comparedThing === undefined
        ? []
        : takesFor(comparedShot, comparedThing, watched, again),
    [comparedShot, comparedThing, watched, again],
  )
  useEffect(() => {
    if (tool !== "takes" || shown === null) return
    if (read.cuts[shotAt(shown, player.frame.get())]?.slide !== asked?.slide) setTool(null)
  }, [tool, asked, shown, read.cuts, player.frame, current])
  const openTool = (next: FilmTool | null) => {
    if (next === "takes" && cut !== undefined) setAsked({ slide: cut.slide, again: 0 })
    if (next === "takes" && player.playing.get()) player.toggle()
    setTool(next)
  }
  const opener = useRef<HTMLButtonElement>(null)
  const shut = () => {
    if (moving.cancel()) return true
    if (open === null) return false
    if (document.activeElement?.closest("[data-film-ideas], [data-film-tools]") != null) opener.current?.focus()
    openTool(null)
    return true
  }
  const slides = useMemo(() => read.cuts.map(({ slide }) => slide), [read.cuts])
  const [picks, setPicks] = useState(nothingPicked)
  const selection = picks.slide === cut?.slide ? picks.selection : noSelection
  const aira = useAiraTarget({ client, slides, slide: cut?.slide, grid: false, layers: selection.ids })
  const remote = useRef<AiraRemote | null>(null)
  const editingRuns = useEditingNow(client, now)
  const compact = useCompactEditor()
  const [airaShown, setAiraShown] = useKeptOpen("slides", compact && film !== null)
  const [talk, setTalk] = useState<AiraNow | null>(null)
  const onNow = useMemo(() => onceAsked(id, setTalk), [id])
  const blank = film === null && !opening && !failed && !viewOnly
  useFilmName(client, blank ? talk : null)
  const starting = blank && (talk === null || (talk.count === 0 && talk.closed !== true))
  const [begun, setBegun] = useState(blank)
  const airaOpen = begun || airaShown || starting
  const [airaWorking, setAiraWorking] = useChangedState(false)
  const finishedAway = useAiraTabTitle(name)
  const here = cut?.slide
  const { pickSlide } = aira
  const aimed = useRef<doom.NodeId | undefined>(undefined)
  const aim = (slide: doom.NodeId | undefined) => {
    aimed.current = slide
    pickSlide(slide)
  }
  useEffect(() => {
    const seen = shown === null ? undefined : read.cuts[shotAt(shown, player.frame.get())]?.slide
    if (aimed.current === seen) return
    aimed.current = undefined
    pickSlide(undefined)
  }, [here, pickSlide, shown, read.cuts, player.frame])
  useEffect(() => {
    client.reportSelection(here === undefined ? undefined : { slide: here, ids: selection.ids })
  }, [client, here, selection.ids])
  const watching = useSyncExternalStore(player.watching.subscribe, player.watching.get)
  const busy = draft !== null || moving.move !== null || tool !== null || exporting || watching
  const showShot = useShownShots(client, { player, layers, seen, busy, talk })
  useNewShape(client, shape.choose, busy || viewOnly)
  const pick = (picked: PhotoCut, shot: doom.FilmShot) => {
    const writes = shotWrites(picked, shot)
    if (writes.length === 0 || client.push(writes).ok) showShot(picked.slide)
  }
  const photos = useFilmPhotos(client, id, {
    say,
    used: showShot,
    landed: (slide) => {
      if (slide === cut?.slide && !player.playing.get()) showShot(slide)
    },
  })
  const stuck = useNewerReload(
    client,
    draft !== null || moving.move !== null || photos.busy || exporting || airaWorking,
  )
  const notice: ThinNotice | null = stuck ? "newer" : saved
  const bringPhotos = useLatestCallback((files: readonly File[]) => photos.add(files, undefined))
  const goToShot = useLatestCallback(showShot)
  const givePhotos = (files: readonly File[]) => {
    if (files.length > 0) remote.current?.attach(files)
  }
  const askAira = (text: string) => {
    setAiraShown(true)
    remote.current?.write(text)
  }
  const sendAira = (text: string) => {
    if (talk?.answering === true || remote.current?.ask(text) !== true) askAira(text)
    else setAiraShown(true)
  }
  const stopPhoto = (key: number) => {
    remote.current?.wait()
    photos.stop(key)
  }
  const addPhotos = (files: readonly File[]) => {
    if (target === null || files.length === 0) return
    openTool("photos")
    photos.add(files, target.cut.slide)
  }
  const dropping = usePhotoDrop(viewOnly ? null : film === null ? givePhotos : target === null ? null : addPhotos)
  const take = (index: number) => {
    if (comparing === null || index >= takes.length || moving.move !== null) return
    shut()
    pick(comparing, withTake(takes, index) ?? comparing.kept)
  }
  const holding = useRef(false)
  const [hold] = useState(() => (now: boolean) => {
    holding.current = now
  })
  useFilmKeys(shown, player, {
    held: holding,
    shut,
    change: viewOnly ? null : (kind) => change(kind, current),
    take: comparing === null ? null : take,
  })
  const touched = viewOnly || lost || shape.other !== null || cut === undefined || isPhotoCut(cut) ? null : cut
  const [panel, setPanel] = useKeptPanel(id)
  const designing = panel === "design" && touched !== null
  const tools = barHeight + (open === null || open === "takes" ? 24 : trayHeight + 32)
  return (
    <div
      {...dropping.drop}
      className="window-frame relative flex bg-canvas"
      data-editor-frame={id}
      data-film-ready={player.player === null ? undefined : id}
    >
      <EditorToaster />
      <FilmHead client={client} start={start} viewOnly={viewOnly} viewer={viewer} />
      {capture === null ? null : <SlideScreenshots client={client} capture={capture} />}
      <ThinNoticeView notice={notice} onTryAgain={() => void client.saved().then(() => window.location.reload())} />
      <div className={cn("flex min-w-0 flex-1 flex-col", starting && "hidden")}>
        <div className="relative flex min-h-0 flex-1 flex-col bg-canvas">
          {viewOnly ? (
            <div className="absolute top-3 right-3 z-10">
              <FilmShapeControl client={client} choice={shape} />
            </div>
          ) : (
            <div className="absolute top-3 right-3 z-10 flex items-center gap-2">
              {touched === null || !airaOpen ? null : (
                <PanelSwitch active={designing ? "design" : "agent"} onPick={setPanel} />
              )}
              <PanelToggle
                open={airaOpen}
                working={airaWorking}
                onOpen={(open) => {
                  setBegun(false)
                  setAiraShown(open)
                }}
              />
              {film === null ? null : (
                <ShareControl client={client} deck={id} name={name} live={shareLive} start={start} />
              )}
              {film === null || lost ? null : (
                <FilmShapeControl
                  client={client}
                  choice={shape}
                  edits={{ slide: cut?.slide, ask: sendAira, working: airaWorking && talk?.answering !== true, say }}
                />
              )}
              {film === null || lost ? null : (
                <ExportControl
                  client={client}
                  film={player}
                  name={name}
                  shown={film}
                  shape={shape.shape}
                  deck={id}
                  typefaces={typefaces}
                  onBusy={setExporting}
                  say={say}
                />
              )}
            </div>
          )}
          {shown === null ? (
            failed ? (
              <Told words={filmCopy.closed} onRetry={retry} />
            ) : opening ? (
              <div aria-busy="true" className="flex-1" />
            ) : viewOnly ? (
              <Told words={filmCopy.empty} />
            ) : (
              <FilmStart
                deck={id}
                wide={read.wide}
                photos={photos}
                working={airaWorking}
                closed={talk?.closed === true}
                onStop={stopPhoto}
              />
            )
          ) : (
            <FilmStage
              shape={shown.shape}
              ground={groundOf(shown.shots[0])}
              film={player}
              below={target === null ? 28 : tools}
              over={(spot) =>
                touched === null ? null : (
                  <FilmTouch
                    key={touched.slide}
                    deck={id}
                    client={hand}
                    cut={touched}
                    film={shown}
                    player={player}
                    trial={trial}
                    spot={spot}
                    selection={selection}
                    onSelection={(selection) => setPicks({ slide: touched.slide, selection })}
                    onHold={hold}
                  />
                )
              }
            >
              {comparing === null || film === null ? null : (
                <TakesView
                  slide={comparing.slide}
                  takes={takes}
                  again={again}
                  film={film}
                  player={player}
                  below={tools}
                  onPick={take}
                  onLeave={() => openTool(null)}
                />
              )}
              <FilmTrouble film={player} />
              {player.trouble === null && lostTypeface !== null ? (
                <div role="status" className="absolute inset-x-0 top-20 flex justify-center px-6">
                  {typefaces.trying ? (
                    <ActionPill text={filmCopy.loadingTypeface(typefaces.lost)} />
                  ) : (
                    <ActionPill text={lostTypeface} action={filmCopy.retry} onAct={typefaces.again} />
                  )}
                </div>
              ) : null}
              {target === null || film === null ? null : (
                <IdeaTray
                  {...target}
                  deck={id}
                  read={read}
                  photos={photos}
                  open={open}
                  opener={opener}
                  film={film}
                  player={player}
                  onOpen={openTool}
                  onAgain={() => setAsked({ slide: target.cut.slide, again: again + 1 })}
                  onPick={(picked, { shot }) => pick(picked, shot)}
                />
              )}
              {dropping.over ? (
                <div
                  data-film-drop
                  className="pointer-events-none absolute inset-2 flex items-start justify-center rounded-xl pt-16 ring-2 ring-ring ring-inset"
                >
                  <StatusPill layout="message">{filmCopy.photos.drop}</StatusPill>
                </div>
              ) : null}
            </FilmStage>
          )}
        </div>
        {film === null || shown === null ? null : (
          <FilmTimeline
            cuts={read.cuts}
            film={film}
            shown={shown}
            player={player}
            span={draft?.span ?? null}
            readOnly={viewOnly}
            moving={moving}
            shotMenu={shotMenu}
            onDraft={setDraft}
            onShot={aim}
            onMusic={(level) => push(musicWrites(client.view(), level))}
            onLength={(cut, beats) => push(lengthWrites(client.view(), cut, beats))}
            onHistory={(kind) => client[kind]()}
          />
        )}
      </div>
      {viewOnly ? null : (
        <FilmAira
          client={client}
          editingRuns={editingRuns}
          player={drawer}
          layers={layers}
          redraws={player.redraws}
          photos={photos}
          remote={remote}
          target={aira.target}
          hasShots={film !== null || opening}
          slides={slides}
          start={start}
          compact={compact}
          shown={airaOpen && !designing}
          starting={starting}
          deck={id}
          wide={read.wide}
          onNow={onNow}
          onAdd={bringPhotos}
          onSlide={goToShot}
          onWorking={setAiraWorking}
          onFinishedAway={finishedAway}
        />
      )}
      {touched === null || !designing || !airaOpen ? null : (
        <ResizablePanel panel="design" compact={compact}>
          <DesignPanel
            deck={id}
            client={hand}
            slide={touched.slide}
            slideNumber={current + 1}
            selection={selection}
            onSelection={(selection) => setPicks({ slide: touched.slide, selection })}
            words={null}
            onCrop={() => undefined}
            onLinkWords={() => undefined}
          />
        </ResizablePanel>
      )}
      {film === null && dropping.over ? (
        <div
          data-film-drop
          className="pointer-events-none absolute inset-2 flex items-start justify-center rounded-xl pt-16 ring-2 ring-ring ring-inset"
        >
          <StatusPill layout="message">{filmCopy.start.drop}</StatusPill>
        </div>
      ) : null}
      {viewOnly ? null : shotMenu.menu}
      <Announcer message={said} />
    </div>
  )
}
