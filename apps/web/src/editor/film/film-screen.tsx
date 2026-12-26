import * as doom from "@airdesign/doom"
import type { Film } from "@airdesign/film"
import { useMemo, useRef, useState, useSyncExternalStore } from "react"
import { Announcer } from "@/components/ui/announcer"
import { AirdesignMark } from "@/components/ui/airdesign-mark"
import { ActionPill } from "@/components/ui/action-pill"
import { Button } from "@/components/ui/button"
import { filmCopy } from "@/copy/film-copy"
import { productCopy } from "@/copy/product-copy"
import { useSaveNotice } from "@/editing/save-shown"
import { useDoomSlice } from "@/lib/doom-slice"
import { useNewerReload } from "@/lib/newer-build"
import {
  deckName,
  type EditorClient,
  EditorToaster,
  renameDeck,
  type ThinNotice,
  ThinNoticeView,
} from "../deck-session/index"
import { useGridHistoryKeys } from "../grid/index"
import { type EditorStart, useAiraTabTitle } from "../shell/index"
import { DeckTitle, Island, LiveSaveStatus } from "../slide-list/index"
import { useViewOnly, ViewOnlyMark } from "../viewer/index"
import { FilmStage } from "./film-stage"
import type { Idea, IdeaGroup } from "./film-ideas"
import { shotAt } from "./film-time"
import { type FilmDraft, FilmTimeline } from "./film-timeline"
import { lengthWrites, shotWrites, tempoWrites } from "./film-writes"
import { barHeight, calm, IdeaTray, trayHeight } from "./idea-tray"
import { type FilmCut, filmOf, readFilm, sameFilm } from "./read-film"
import { useFilmKeys } from "./use-film-keys"
import { useFilmPlayer } from "./use-film-player"
import { useShotChanges } from "./use-shot-changes"
import { useShotMenu } from "./use-shot-menu"
import { useShotMove } from "./use-shot-move"
import { placeNear } from "./shot-order"

function drafted(film: Film, draft: FilmDraft): Film {
  if (draft.kind === "tempo") return { ...film, bpm: draft.bpm }
  const [first, ...rest] = film.shots
  const lasts = (shot: Film["shots"][number]) => (shot.id === draft.slide ? { ...shot, beats: draft.beats } : shot)
  return { ...film, shots: [lasts(first), ...rest.map(lasts)] }
}

const stillThere = (draft: FilmDraft, cuts: readonly FilmCut[]) =>
  draft.kind === "tempo" || cuts.some(({ slide }) => slide === draft.slide)

function Head({
  client,
  start,
  viewOnly,
  viewer,
}: {
  readonly client: EditorClient
  readonly start: EditorStart
  readonly viewOnly: boolean
  readonly viewer: boolean
}) {
  const title = useDoomSlice(client, deckName)
  useAiraTabTitle(title)
  const save = useMemo(() => ({ client, sample: start.save }), [client, start.save])
  return (
    <div className="absolute top-3 left-3 z-10">
      <Island>
        <a
          href="/"
          aria-label={productCopy.goToDecks}
          className="flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-black/4"
        >
          <AirdesignMark size={20} />
        </a>
        <DeckTitle
          title={title}
          className="max-w-60 pr-2 pl-0.5"
          {...(viewOnly ? {} : { onRename: (name: string) => renameDeck(client, name) })}
        />
        {viewOnly ? null : <LiveSaveStatus source={save} />}
        <ViewOnlyMark shown={viewer} />
      </Island>
    </div>
  )
}

function Told({ words, onRetry }: { readonly words: string; readonly onRetry?: () => void }) {
  return (
    <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-canvas px-6 text-center">
      <p role="alert" className="max-w-100 text-balance text-[length:var(--type-body)] text-foreground">
        {words}
      </p>
      {onRetry === undefined ? null : (
        <Button type="button" variant="outline" onClick={onRetry}>
          {filmCopy.retry}
        </Button>
      )}
    </div>
  )
}

export function FilmScreen({
  client,
  id,
  start,
}: {
  readonly client: EditorClient
  readonly id: string
  readonly start: EditorStart
}) {
  const { viewOnly, viewer } = useViewOnly(client, start.viewOnly)
  const read = useDoomSlice(client, readFilm, sameFilm)
  const film = useMemo(() => filmOf(read), [read])
  const [held, setDraft] = useState<FilmDraft | null>(null)
  const draft = held !== null && !viewOnly && stillThere(held, read.cuts) ? held : null
  if (held !== null && draft === null) setDraft(null)
  const shown = useMemo(() => (film === null || draft === null ? film : drafted(film, draft)), [film, draft])
  const player = useFilmPlayer(id, shown)
  useGridHistoryKeys(!viewOnly, client)
  const saved = useSaveNotice(client, start.save)
  const { said, move, change } = useShotChanges(client, read.cuts, player.land)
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
  const stuck = useNewerReload(client, draft !== null || moving.move !== null)
  const notice: ThinNotice | null = stuck ? "newer" : saved
  const push = (writes: readonly doom.Write[]) => {
    if (writes.length > 0) client.push(writes)
  }
  const current = useSyncExternalStore(player.frame.subscribe, () =>
    shown === null ? 0 : shotAt(shown, player.frame.get()),
  )
  const cut = read.cuts[current]
  const thing = doom.materialsOf(read.wide).find(([name]) => name === cut?.kept.actors[0]?.cast)?.[1]
  const lost = player.trouble === "browser" || player.trouble === "closed"
  const target = viewOnly || lost || cut === undefined || thing === undefined ? null : { cut, thing }
  const [group, setGroup] = useState<IdeaGroup | null>(null)
  const open = target === null ? null : group
  const opener = useRef<HTMLButtonElement>(null)
  const shut = () => {
    if (moving.cancel()) return true
    if (open === null) return false
    if (document.activeElement?.closest("[data-film-ideas]") != null) opener.current?.focus()
    setGroup(null)
    return true
  }
  useFilmKeys(shown, player, { shut, change: viewOnly ? null : (kind) => change(kind, current) })
  const pick = (picked: FilmCut, { shot }: Idea) => {
    const writes = shotWrites(picked, shot)
    if (writes.length > 0 && !client.push(writes).ok) return
    const changed = filmOf(readFilm(client.view()))
    if (changed !== null && !calm()) player.show(changed, read.cuts.indexOf(picked))
  }
  const tools = barHeight + (open === null ? 24 : trayHeight + 32)
  return (
    <div
      className="window-frame flex flex-col"
      data-editor-frame={id}
      data-film-ready={player.player === null ? undefined : id}
    >
      <EditorToaster />
      <ThinNoticeView notice={notice} onTryAgain={() => void client.saved().then(() => window.location.reload())} />
      <div className="relative flex min-h-0 flex-1 flex-col bg-canvas">
        <Head client={client} start={start} viewOnly={viewOnly} viewer={viewer} />
        {shown === null ? (
          <Told words={filmCopy.empty} />
        ) : (
          <FilmStage
            shape={shown.shape}
            ground={shown.shots[0].ground}
            film={player}
            below={target === null ? 28 : tools}
          >
            {player.trouble === "browser" ? <Told words={filmCopy.browser} /> : null}
            {player.trouble === "closed" ? <Told words={filmCopy.closed} onRetry={player.retry} /> : null}
            {player.trouble === "drawing" ? (
              <div role="alert" className="absolute inset-x-0 top-20 flex justify-center px-6">
                <ActionPill text={filmCopy.drawing} action={filmCopy.retry} onAct={player.retry} />
              </div>
            ) : null}
            {target === null || film === null ? null : (
              <IdeaTray
                {...target}
                open={open}
                opener={opener}
                film={film}
                player={player}
                onOpen={setGroup}
                onPick={pick}
              />
            )}
          </FilmStage>
        )}
      </div>
      {film === null || shown === null ? null : (
        <FilmTimeline
          cuts={read.cuts}
          film={film}
          shown={shown}
          player={player}
          span={draft?.kind === "length" ? draft.span : null}
          readOnly={viewOnly}
          moving={moving}
          shotMenu={shotMenu}
          onDraft={setDraft}
          onTempo={(bpm) => push(tempoWrites(client.view(), bpm))}
          onLength={(cut, beats) => push(lengthWrites(cut, beats))}
          onHistory={(kind) => client[kind]()}
        />
      )}
      {viewOnly ? null : shotMenu.menu}
      <Announcer message={said} />
    </div>
  )
}
