import { useState } from "react"
import { createPortal } from "react-dom"
import type { SlideSize } from "@/editing/canvas-zoom"
import { PresentShow } from "@/present/present-show"
import type { SlidePaint } from "@/present/present-stage"
import { nextShown } from "@/present/present-steps"
import { PresenterView } from "@/present/presenter-view"
import type { Present } from "@/present/use-present"
import type { ShownSlide } from "@/present/present-turn"

export function PresentLayer({
  present,
  title,
  count,
  size,
  paint,
  notesOf,
  onFollow,
  shownOf,
}: {
  present: Present
  title: string
  count: number
  size: SlideSize | null
  paint: SlidePaint
  notesOf?: (index: number) => string
  onFollow?: (point: { readonly x: number; readonly y: number; readonly show: Element }) => boolean
  shownOf?: (index: number) => ShownSlide | undefined
}) {
  const { show } = present
  const [sound, setSound] = useState(false)
  if (show === null && sound) setSound(false)
  if (show === null || size === null) return null
  const shown = { title, count, size, paint, kept: present.kept }
  const moves = {
    onPrevious: () => present.step("previous"),
    onNext: () => present.step("next"),
    onStop: () => present.step("stop"),
  }
  if (show.view === "presenter")
    return createPortal(
      <PresenterView
        {...shown}
        {...moves}
        at={show.at}
        next={show.ended ? null : nextShown({ count, hidden: present.hidden }, show.at)}
        notes={notesOf?.(show.at) ?? ""}
        elapsed={present.elapsed}
        running={present.running}
        onAudience={() => present.step("presenter")}
        onPause={present.pause}
        onRestart={present.restart}
      />,
      document.body,
    )
  return createPortal(
    <PresentShow
      {...shown}
      {...moves}
      at={show.at}
      controls={present.controls}
      typed={show.typed}
      ended={show.ended}
      onPresenter={() => present.step("presenter")}
      onWake={present.wake}
      sound={sound}
      onSound={setSound}
      transitionOf={present.transitionOf}
      morphOf={present.morphOf}
      {...(onFollow === undefined ? {} : { onFollow })}
      {...(shownOf === undefined ? {} : { shownOf })}
    />,
    document.body,
  )
}
