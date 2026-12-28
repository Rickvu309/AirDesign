import * as doom from "@airdesign/doom"
import type { DoomDeck } from "@airdesign/live"
import { pendingDoomFonts, sameSlideView } from "@airdesign/render"
import { memo, useCallback, useMemo, type ComponentProps, type ComponentType, type RefObject } from "react"
import type { AiraTarget } from "@/aira/aira-target"
import type { AiraPointing } from "@/aira/use-target-until-dismissed"
import { AiraPanel } from "@/aira/aira-panel"
import type { AiraNow, AiraPhotos, AiraRemote } from "@/aira/aira-remote"
import type { AiraOpening } from "@/aira/aira-opening"
import type { AiraStart } from "@/aira/aira-start"
import type { RunSlides } from "@/aira/aira-run-views"
import type { WelcomePlace, WelcomeStarter, WelcomeSuggestions } from "@/aira/aira-welcome"
import type { EditingRuns } from "@/editing/use-editing-now"
import { useDoomSlice, type LiveView } from "@/lib/doom-slice"
import { undoAgentRun } from "./agent-undo"
import { slideIdsChangedByRuns, slidesChangedByRuns, viewAtRev } from "./changed-slides"

export type SlidePicture = ComponentType<{
  readonly view: doom.Doom
  readonly slide: doom.NodeId
  readonly width: number
  readonly assetUrl: (asset: string) => string | undefined
}>

const wholeView = (view: doom.Doom) => view

function RunSlide({
  deck,
  slide,
  width,
  Slide,
  assetUrl,
}: {
  readonly deck: LiveView
  readonly slide: doom.NodeId
  readonly width: number
  readonly Slide: SlidePicture
  readonly assetUrl: (asset: string) => string | undefined
}) {
  const same = useCallback((held: doom.Doom, next: doom.Doom) => sameSlideView(held, next, slide), [slide])
  const view = useDoomSlice(deck, wholeView, same)
  return <Slide view={view} slide={slide} width={width} assetUrl={assetUrl} />
}

export const AiraDeckPanel = memo(function AiraDeckPanel({
  deck,
  editingRuns,
  assetUrl,
  Slide,
  start,
  target,
  hasSlides,
  welcome,
  onWorking,
  onFinishedAway,
  slides = [],
  onSlide,
  remote,
  onNow,
  starter,
  suggestions,
  photos,
  opening,
  pointing,
  byHand,
}: {
  readonly deck: Pick<
    DoomDeck,
    "deck" | "undoRun" | "redoRun" | "redoable" | "runTimes" | "view" | "server" | "subscribe"
  >
  readonly editingRuns: EditingRuns
  readonly assetUrl: (asset: string) => string | undefined
  readonly Slide: SlidePicture
  readonly start?: AiraStart
  readonly target?: AiraTarget | undefined
  readonly hasSlides?: boolean | undefined
  readonly welcome?: WelcomePlace
  readonly onWorking?: (working: boolean, on?: AiraTarget) => void
  readonly onFinishedAway?: () => void
  readonly slides?: readonly doom.NodeId[]
  readonly onSlide?: (slide: doom.NodeId) => void
  readonly remote?: RefObject<AiraRemote | null>
  readonly onNow?: (now: AiraNow) => void
  readonly starter?: WelcomeStarter | undefined
  readonly suggestions?: WelcomeSuggestions | undefined
  readonly photos?: AiraPhotos
  readonly opening?: AiraOpening | undefined
  readonly pointing?: AiraPointing | undefined
  readonly byHand?: ComponentProps<typeof AiraPanel>["byHand"]
}) {
  const undo = useMemo(() => undoAgentRun(deck), [deck])
  const runSlides = useMemo((): RunSlides => {
    const byId = new Map(slides.map((slide, at) => [String(slide), { slide, number: at + 1 }]))
    return {
      size: () => doom.deckOf(deck.view()).size,
      numberOf: (slide) => byId.get(slide)?.number,
      paint: (id, width) => {
        const slide = byId.get(id)?.slide
        return slide === undefined ? null : (
          <RunSlide deck={deck} slide={slide} width={width} Slide={Slide} assetUrl={assetUrl} />
        )
      },
      select: (id) => {
        const slide = byId.get(id)?.slide
        if (slide !== undefined) onSlide?.(slide)
      },
      changed: (runs) => slideIdsChangedByRuns(deck.view(), runs),
      subscribe: deck.subscribe,
    }
  }, [deck, slides, Slide, assetUrl, onSlide])
  const runs = useMemo(() => ({ deck, editing: editingRuns }), [deck, editingRuns])
  return (
    <AiraPanel
      key={deck.deck}
      deck={deck.deck}
      hidden={false}
      target={target}
      hasSlides={hasSlides ?? false}
      undo={undo}
      pendingFonts={() => pendingDoomFonts(document)}
      undoneRun={(run) => deck.view().runs.get(run)?.undone}
      runSlides={runSlides}
      runs={runs}
      changedSlides={async (runs, rev, signal) => slidesChangedByRuns(await viewAtRev(deck, rev, signal), runs)}
      {...(byHand === undefined ? {} : { byHand })}
      {...(welcome === undefined ? {} : { welcome })}
      {...(start === undefined ? {} : { start })}
      {...(onWorking === undefined ? {} : { onWorking })}
      {...(onFinishedAway === undefined ? {} : { onFinishedAway })}
      {...(remote === undefined ? {} : { remote })}
      {...(onNow === undefined ? {} : { onNow })}
      {...(starter === undefined ? {} : { starter })}
      {...(suggestions === undefined ? {} : { suggestions })}
      {...(photos === undefined ? {} : { photos })}
      opening={opening}
      pointing={pointing}
    />
  )
})
