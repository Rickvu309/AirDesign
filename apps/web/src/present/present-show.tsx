import { useCallback, useRef, type MouseEvent } from "react"
import type { Props } from "@airdesign/doom"
import type { SlideSize } from "@/editing/canvas-zoom"
import { presentCopy } from "@/copy/present-copy"
import { cn } from "@/lib/class-names"
import { slideNumber } from "@/lib/slide-numbering"
import { focusOnOpen } from "@/present/present-focus"
import { FittedSlide, StageButton, type SlidePaint } from "@/present/present-stage"
import { TransitionLayers } from "@/present/transition-layers"
import type { LayerPairs } from "@airdesign/render/morph-pairs"
import { usePresentCubes } from "@/present/cubes/present-cubes"
import { type ShownSlide, usePresentTurns } from "@/present/present-turn"

type PresentShowProps = {
  readonly title: string
  readonly count: number
  readonly at: number
  readonly size: SlideSize
  readonly paint: SlidePaint
  readonly controls: boolean
  readonly typed: string
  readonly ended: boolean
  readonly kept?: boolean
  readonly onPrevious?: () => void
  readonly onNext?: () => void
  readonly onStop?: () => void
  readonly onPresenter?: () => void
  readonly onWake?: () => void
  readonly transitionOf?: (index: number) => Props["transition"] | null
  readonly morphOf?: (from: number, to: number) => LayerPairs
  readonly onFollow?: (point: { readonly x: number; readonly y: number; readonly show: Element }) => boolean
  readonly shownOf?: (index: number) => ShownSlide | undefined
  readonly sound?: boolean
  readonly onSound?: (on: boolean) => void
}

function held(event: MouseEvent) {
  event.stopPropagation()
}

export function EndOfDeck({ small = false, kept = false }: { small?: boolean; kept?: boolean }) {
  return (
    <div data-present-end className="flex flex-col items-center justify-center gap-1.5 text-center">
      <p
        className={cn(
          "font-medium text-[var(--white-80)]",
          small ? "text-[length:var(--type-dense)]" : "text-[length:var(--type-title)]",
        )}
      >
        {presentCopy.end}
      </p>
      {small ? null : (
        <p className="text-[length:var(--type-dense)] text-[var(--stage-quiet)]">
          {kept ? presentCopy.restartHint : presentCopy.endHint}
        </p>
      )}
    </div>
  )
}

type SoundSwitch = { readonly on: boolean; readonly flip: (event: MouseEvent) => void }

function ShowControls({ sound, ...props }: Omit<PresentShowProps, "sound"> & { readonly sound: SoundSwitch | null }) {
  return (
    <div
      data-show-controls
      onClick={held}
      className={cn(
        "absolute bottom-4 left-4 z-20 flex items-center gap-0.5 rounded-xl bg-ink p-1 shadow-[0_0_0_1px_var(--stage-hover)] transition-opacity duration-200 ease-out motion-reduce:transition-none",
        props.controls ? "opacity-100" : "opacity-0 focus-within:opacity-100",
      )}
    >
      <StageButton
        icon="chevl"
        label={presentCopy.previous}
        keys="←"
        {...(props.onPrevious === undefined ? {} : { onClick: props.onPrevious })}
      />
      <span
        aria-hidden
        className="min-w-14 px-1 text-center text-[length:var(--type-dense)] text-[var(--white-80)] tabular-nums"
      >
        {slideNumber(props.at)} / {props.count}
      </span>
      <StageButton
        icon="chevr"
        label={presentCopy.next}
        keys="→"
        {...(props.onNext === undefined ? {} : { onClick: props.onNext })}
      />
      <span aria-hidden className="mx-1 block h-5 w-px bg-[var(--stage-hover)]" />
      <StageButton
        icon="presenter"
        label={presentCopy.presenter}
        keys="P"
        {...(props.onPresenter === undefined ? {} : { onClick: props.onPresenter })}
      />
      {props.kept === true ? null : (
        <StageButton
          icon="x"
          label={presentCopy.stop}
          keys="Esc"
          {...(props.onStop === undefined ? {} : { onClick: props.onStop })}
        />
      )}
      {sound === null ? null : (
        <StageButton
          icon={sound.on ? "sound" : "soundOff"}
          label={sound.on ? presentCopy.soundOff : presentCopy.soundOn}
          onClick={sound.flip}
        />
      )}
    </div>
  )
}

function GoTo({ typed }: { typed: string }) {
  return (
    <div
      data-present-go-to
      className="absolute bottom-4 left-1/2 flex h-9 -translate-x-1/2 items-center gap-2 rounded-lg bg-ink px-3 text-[length:var(--type-dense)] text-[var(--white-80)] shadow-[0_0_0_1px_var(--stage-hover)]"
    >
      <span className="tabular-nums">{presentCopy.goTo(typed)}</span>
      <kbd className="rounded-sm px-1.5 font-sans text-[length:var(--type-caption)] text-[var(--stage-quiet)] shadow-[inset_0_0_0_1px_var(--stage-hover)]">
        {presentCopy.enter}
      </kbd>
    </div>
  )
}

function TurnNotice({ message }: { message: string }) {
  return (
    <p
      role="status"
      className="pointer-events-none absolute top-4 left-1/2 w-max max-w-[90%] -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-center text-[length:var(--type-dense)] text-[var(--white-80)] shadow-[0_0_0_1px_var(--stage-hover)]"
    >
      {message}
    </p>
  )
}

function none() {
  return null
}

function noPairs(): LayerPairs {
  return []
}

export function PresentShow(props: PresentShowProps) {
  const stage = useRef<HTMLElement | null>(null)
  const opened = useCallback((node: HTMLElement | null) => {
    stage.current = node
    focusOnOpen(node)
  }, [])
  const notice = usePresentTurns(stage, props.ended ? -1 : props.at, props.shownOf)
  const on = props.sound === true
  const offered = usePresentCubes(stage, props.ended ? -1 : props.at, props.shownOf, on)
  const flip = (event: MouseEvent) => {
    props.onSound?.(!on)
    if (event.detail > 0) focusOnOpen(stage.current)
  }
  const sound = offered ? { on, flip } : null
  const step = props.ended ? props.onStop : props.onNext
  const onStage =
    step === undefined
      ? undefined
      : (event: MouseEvent) => {
          const point = { x: event.clientX, y: event.clientY, show: event.currentTarget }
          if (!props.ended && props.onFollow?.(point) === true) return
          step()
        }
  const said = props.ended ? presentCopy.end : presentCopy.position(slideNumber(props.at), props.count)
  return (
    <section
      aria-label={props.title}
      data-present-show
      data-controls={props.controls}
      className={cn("fixed inset-0 z-50 bg-stage outline-none select-none", !props.controls && "cursor-none")}
      tabIndex={-1}
      ref={opened}
      {...(onStage === undefined ? {} : { onClick: onStage })}
      {...(props.onWake === undefined ? {} : { onPointerMove: props.onWake })}
    >
      <FittedSlide
        index={props.at}
        size={props.size}
        paint={props.paint}
        className="size-full"
        layers={(width) => (
          <TransitionLayers
            at={props.at}
            width={width}
            size={props.size}
            paint={props.paint}
            transitionOf={props.transitionOf ?? none}
            morphOf={props.morphOf ?? noPairs}
          />
        )}
      >
        <div data-present-cubes className="pointer-events-none absolute inset-0 z-10" />
        {props.ended || props.typed === "" ? null : <GoTo typed={props.typed} />}
        {props.ended || notice === null ? null : <TurnNotice message={notice} />}
        {props.ended ? null : <ShowControls {...props} sound={sound} />}
      </FittedSlide>
      {props.ended ? (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-stage">
          <EndOfDeck kept={props.kept === true} />
        </div>
      ) : null}
      {props.ended ? <ShowControls {...props} sound={sound} /> : null}
      <p className="sr-only" aria-live="polite">
        {said}
      </p>
    </section>
  )
}
