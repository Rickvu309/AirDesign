import * as doom from "@airdesign/doom"
import type { DoomDeck } from "@airdesign/live"
import { pendingDoomFonts } from "@airdesign/render"
import { memo, useMemo, useSyncExternalStore, type ComponentType } from "react"
import type { AiraTarget } from "@/aira/aira-target"
import { AiraPanel, type AiraStart } from "@/aira/aira-panel"
import type { RunSlides } from "@/aira/aira-run-views"
import type { WelcomePlace } from "@/aira/aira-welcome"
import { captureReviewSlides } from "@/editing/slide-capture"
import { undoAgentRun } from "./agent-undo"
import { slideIdsChangedByRuns, slidesChangedByRuns, viewAtRev } from "./changed-slides"

export type SlidePicture = ComponentType<{
  readonly view: doom.Doom
  readonly slide: doom.NodeId
  readonly width: number
  readonly assetUrl: (asset: string) => string | undefined
}>

export const AiraDeckPanel = memo(function AiraDeckPanel({
  deck,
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
}: {
  readonly deck: Pick<DoomDeck, "deck" | "undoRun" | "view" | "server" | "subscribe">
  readonly assetUrl: (asset: string) => string | undefined
  readonly Slide: SlidePicture
  readonly start?: AiraStart
  readonly target?: AiraTarget | undefined
  readonly hasSlides?: boolean | undefined
  readonly welcome?: WelcomePlace
  readonly onWorking?: (working: boolean) => void
  readonly onFinishedAway?: () => void
  readonly slides?: readonly doom.NodeId[]
  readonly onSlide?: (slide: doom.NodeId) => void
}) {
  const view = useSyncExternalStore(deck.subscribe, deck.view, deck.view)
  const undo = useMemo(() => undoAgentRun(deck), [deck])
  const runSlides = useMemo((): RunSlides => {
    const byId = new Map(slides.map((slide, at) => [String(slide), { slide, number: at + 1 }]))
    return {
      numberOf: (slide) => byId.get(slide)?.number,
      lineEnd: (node) => {
        const id = doom.readNodeId(node)
        if (id === undefined) return {}
        const slide = byId.get(doom.slideOf(view, id) ?? "")?.number
        const text = doom.propOf(view.nodes.get(id), "text")
        if (text === undefined) return slide === undefined ? {} : { slide }
        const { theme } = doom.deckOf(view)
        const span = text.spans.at(-1)
        const { family, weight } = doom.paintedFace(
          span?.font ?? doom.textFont(text, theme),
          theme.textStyles[text.style].weight,
          span?.bold,
        )
        return { ...(slide === undefined ? {} : { slide }), text: text.chars, face: { family, weight } }
      },
      paint: (id, width) => {
        const slide = byId.get(id)?.slide
        return slide === undefined ? null : <Slide view={view} slide={slide} width={width} assetUrl={assetUrl} />
      },
      select: (id) => {
        const slide = byId.get(id)?.slide
        if (slide !== undefined) onSlide?.(slide)
      },
      changed: (runs) => slideIdsChangedByRuns(view, runs),
    }
  }, [view, slides, Slide, assetUrl, onSlide])
  return (
    <AiraPanel
      key={deck.deck}
      deck={deck.deck}
      hidden={false}
      target={target}
      hasSlides={hasSlides ?? false}
      undo={undo}
      pendingFonts={() => pendingDoomFonts(document)}
      captureReview={(options) => captureReviewSlides(deck.server(), assetUrl, options)}
      undoneRun={(run) => view.runs.get(run)?.undone}
      runSlides={runSlides}
      changedSlides={async (runs, rev, signal) => slidesChangedByRuns(await viewAtRev(deck, rev, signal), runs)}
      {...(welcome === undefined ? {} : { welcome })}
      {...(start === undefined ? {} : { start })}
      {...(onWorking === undefined ? {} : { onWorking })}
      {...(onFinishedAway === undefined ? {} : { onFinishedAway })}
    />
  )
})
