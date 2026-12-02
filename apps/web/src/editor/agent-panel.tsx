import type * as doom from "@airdesign/doom"
import { pendingDoomFonts } from "@airdesign/render"
import { useMemo } from "react"
import type { AiraTarget } from "@/aira/aira-target"
import { AiraPanel, type AiraStart } from "@/aira/aira-panel"
import { captureReviewSlides } from "@/editing/slide-capture"
import { undoAgentRun } from "./agent-undo"
import type { EditorClient } from "./use-deck"

export function AgentPanel({
  deck,
  view,
  assetUrl,
  start,
  target,
  hasSlides,
  onWorking,
  onFinishedAway,
}: {
  readonly deck: Pick<EditorClient, "deck" | "undoRun" | "view" | "server">
  readonly view: doom.Doom
  readonly assetUrl: (asset: string) => string | undefined
  readonly start?: AiraStart
  readonly target?: AiraTarget | undefined
  readonly hasSlides?: boolean | undefined
  readonly onWorking?: (working: boolean) => void
  readonly onFinishedAway?: () => void
}) {
  const undo = useMemo(() => undoAgentRun(deck), [deck])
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
      {...(start === undefined ? {} : { start })}
      {...(onWorking === undefined ? {} : { onWorking })}
      {...(onFinishedAway === undefined ? {} : { onFinishedAway })}
    />
  )
}
