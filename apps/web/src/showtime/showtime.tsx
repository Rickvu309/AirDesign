import {
  useCallback,
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
  type PointerEvent,
  type SyntheticEvent,
} from "react"
import { Volume2Icon, VolumeXIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { showtimeCopy } from "@/copy/showtime-copy"
import { photographFirstSlide, titleOf, writeFirstSlide, type FirstDeck, type Framed } from "./first-slide"
import { NameAsk } from "./name-ask"
import { runShow, type Running } from "./run-show"
import { createBoard, emptyParts, type Parts } from "./show-state"
import { createSound, type Sound } from "./sound"
import { TopicAsk } from "./topic-ask"
import "./showtime.css"

export type ShowtimeProps = {
  readonly name: string | undefined
  readonly onName: (name: string) => void
  readonly onTopic: (words: string, opened: (deck: FirstDeck) => void) => void
  readonly onSkip: () => void
  readonly onEnd: () => void
  readonly onBroken: () => void
}

const lineLeaves = 160
const quiet = "button, form, input, textarea"

const keepInside = (event: SyntheticEvent) => event.stopPropagation()

function keepKeys(host: HTMLElement, signal: AbortSignal): void {
  const outside = (event: Event) => {
    if (!(event.target instanceof Node && host.contains(event.target))) event.stopImmediatePropagation()
  }
  for (const kind of ["keydown", "keyup", "paste", "copy", "cut"])
    window.addEventListener(kind, outside, { capture: true, signal })
}

export function Showtime({ name, onName, onTopic, onSkip, onEnd, onBroken }: ShowtimeProps) {
  const [board] = useState(createBoard)
  const show = useSyncExternalStore(board.subscribe, board.read)
  const dialog = useRef<HTMLDialogElement>(null)
  const parts = useRef(emptyParts())
  const running = useRef<Running>(undefined)
  const sound = useRef<Sound>(undefined)
  const [loud, setLoud] = useState(false)
  const [fast, setFast] = useState(false)
  const ask = useEffectEvent(onTopic)
  const end = useEffectEvent(onEnd)
  const broken = useEffectEvent(onBroken)
  const begin = useEffectEvent((host: HTMLElement, signal: AbortSignal) => {
    sound.current = createSound(signal)
    running.current = runShow({
      host,
      board,
      parts: parts.current,
      sound: sound.current,
      signal,
      still: window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      pixels: window.devicePixelRatio,
      name,
      onTopic: (words, by) =>
        new Promise<Framed | undefined>((done) => {
          ask(words, (deck) => {
            writeFirstSlide(deck, { title: titleOf(words), by })
            photographFirstSlide(deck).then(done, () => done(undefined))
          })
        }),
      onEnd: () => end(),
      onBroken: () => broken(),
    })
    if (running.current === undefined) broken()
  })
  useEffect(() => {
    const host = dialog.current
    if (host === null) return
    const ends = new AbortController()
    if (!host.open) host.showModal()
    keepKeys(host, ends.signal)
    begin(host, ends.signal)
    return () => ends.abort()
  }, [])
  const place = useCallback((part: Partial<Parts>) => void Object.assign(parts.current, part), [])
  const hurry = (on: boolean) => {
    running.current?.hurry(on)
    setFast(on)
  }
  const press = ({ target, currentTarget, pointerId }: PointerEvent) => {
    if (show.scene !== "night" || !(target instanceof Element) || target.closest(quiet) !== null) return
    currentTarget.setPointerCapture(pointerId)
    hurry(true)
  }
  const { asking, clock, cough, lines, scene, asleep } = show
  return (
    <dialog
      ref={dialog}
      className="showtime"
      data-scene={scene}
      data-asking={asking}
      data-fast={fast || undefined}
      aria-label={showtimeCopy.title}
      onCancel={(event) => {
        event.preventDefault()
        onSkip()
      }}
      onPointerDown={press}
      onLostPointerCapture={() => hurry(false)}
      onKeyDown={keepInside}
      onKeyUp={keepInside}
      onPaste={keepInside}
      onCopy={keepInside}
      onCut={keepInside}
    >
      <div className="showtime-says" aria-live="polite">
        {lines.map(({ id, text, more, gone }) => (
          <div key={id} data-gone={gone || undefined}>
            <GoneLine gone={gone} onGone={() => board.forget(id)} />
            <p>{text}</p>
            {more === undefined ? null : <small>{more}</small>}
          </div>
        ))}
      </div>
      {asking === "name" ? (
        <NameAsk
          onTyped={(words) => board.typed?.(words)}
          onSaved={(saved) => {
            onName(saved)
            board.answer(saved)
          }}
        />
      ) : null}
      {asking === "topic" ? (
        <TopicAsk onPart={place} onTyped={(words) => board.typed?.(words)} onAnswer={board.answer} />
      ) : null}
      {clock === undefined ? null : (
        <p className="showtime-clock" role="timer" data-late={clock.late || undefined}>
          {clock.text}
        </p>
      )}
      {cough === undefined ? null : (
        <p className="showtime-cough" style={{ left: cough.x, top: cough.y }}>
          {showtimeCopy.cough}
        </p>
      )}
      <canvas className="showtime-card" aria-hidden="true" ref={(card) => place({ card })} />
      {asleep ? (
        <svg className="showtime-lids" aria-hidden="true">
          <path ref={(lids) => place({ lids })} />
        </svg>
      ) : null}
      {scene === "night" ? (
        <>
          {asking === undefined && clock === undefined ? (
            <p className="showtime-hurry" aria-hidden="true">
              {showtimeCopy.hurry}
            </p>
          ) : null}
          <div className="showtime-controls">
            <Button
              variant="stage"
              aria-label={showtimeCopy.sound}
              aria-pressed={loud}
              onClick={() => {
                sound.current?.turn(!loud)
                setLoud(!loud)
              }}
            >
              {loud ? <Volume2Icon aria-hidden="true" /> : <VolumeXIcon aria-hidden="true" />}
              {loud ? showtimeCopy.soundOn : showtimeCopy.soundOff}
            </Button>
            <Button variant="stage" onClick={onSkip}>
              {showtimeCopy.skip}
            </Button>
          </div>
        </>
      ) : null}
    </dialog>
  )
}

function GoneLine({ gone, onGone }: { readonly gone: boolean; readonly onGone: () => void }) {
  const leave = useEffectEvent(onGone)
  useEffect(() => {
    if (!gone) return
    const timer = setTimeout(leave, lineLeaves)
    return () => clearTimeout(timer)
  }, [gone])
  return null
}
