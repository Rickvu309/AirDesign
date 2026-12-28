import { DropdownMenuItem } from "@/components/ui/dropdown-menu"
import { filmCopy } from "@/copy/film-copy"
import { type PointerEvent, type MouseEvent, type ReactNode, useLayoutEffect, useRef, useState } from "react"
import { type SlideKey, SlideMenu, type SlideMenuAnchor } from "../slide-list/index"
import type { FilmCut } from "@/film-read/read-film"
import { focusShot } from "./use-shot-changes"

type Opened = {
  readonly slide: FilmCut["slide"]
  readonly anchor: SlideMenuAnchor
  readonly pointer: boolean
  readonly opener: HTMLElement | null
}

const pointAt = ({ clientX, clientY }: MouseEvent | PointerEvent): SlideMenuAnchor => ({
  getBoundingClientRect: () => new DOMRect(clientX, clientY, 0, 0),
})

export function useShotMenu(
  cuts: readonly FilmCut[],
  onChoose: (change: SlideKey, index: number) => void,
  onAsk: (slide: FilmCut["slide"]) => void,
) {
  const [opened, setOpened] = useState<Opened | null>(null)
  const left = useRef<{ readonly opener: HTMLElement | null; readonly keyboard: boolean } | null>(null)
  const asking = useRef(false)
  const index = cuts.findIndex(({ slide }) => slide === opened?.slide)
  if (opened !== null && index === -1) setOpened(null)
  useLayoutEffect(() => {
    const back = left.current
    if (opened !== null || back === null) return
    left.current = null
    if (back.opener === null) focusShot(back.keyboard)
    else back.opener.focus({ preventScroll: true, focusVisible: back.keyboard })
  }, [opened])
  const menu: ReactNode =
    opened === null || index === -1 ? null : (
      <SlideMenu
        open
        across
        anchor={opened.anchor}
        pointer={opened.pointer}
        index={index}
        count={cuts.length}
        skipped={false}
        onSkip={undefined}
        onChoose={(change) => onChoose(change, index)}
        onOpenChange={(next, keyboard) => {
          if (next) return
          setOpened(null)
          if (asking.current) onAsk(opened.slide)
          else left.current = { opener: opened.opener, keyboard }
          asking.current = false
        }}
      >
        <DropdownMenuItem variant="editor" onClick={() => (asking.current = true)}>
          {filmCopy.touch.ask}
        </DropdownMenuItem>
      </SlideMenu>
    )
  return {
    menu,
    openAt: (slide: FilmCut["slide"], event: MouseEvent) => {
      event.preventDefault()
      setOpened({ slide, anchor: pointAt(event), pointer: true, opener: null })
    },
    openFrom: (slide: FilmCut["slide"], opener: HTMLElement) =>
      setOpened({ slide, anchor: opener, pointer: false, opener }),
  }
}

export type ShotMenu = ReturnType<typeof useShotMenu>
