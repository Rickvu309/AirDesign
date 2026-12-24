import "@/daydream/daydream.css"
import "@/daydream/looks-art.css"
import {
  useCallback,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type Ref,
} from "react"
import { useChristmas } from "@/christmas/season"
import { daydreamCopy } from "@/copy/daydream-copy"
import { dreams, nextDream } from "@/daydream/dreams"
import { forgetWidths } from "@/daydream/measure"
import { curves } from "@/daydream/moves"
import { loadSerif, serifWait } from "@/daydream/serif-font"
import { SlideView } from "@/daydream/slide-view"
import { caretOf } from "@/daydream/space/caret"
import { zoneAround } from "@/daydream/space/clear-zone"
import { followHands } from "@/daydream/space/hands"
import { leavePage } from "@/daydream/space/leave"
import { ringFor } from "@/daydream/space/ring"
import { createSpace, type Space } from "@/daydream/space/space"
import { quietStory, tell } from "@/daydream/story"
import { turnCard } from "@/daydream/turn-card"

export type DaydreamHandle = { readonly leave: () => void }

export type DaydreamProps = {
  readonly ref?: Ref<DaydreamHandle>
  readonly text: string
  readonly headline: HTMLElement | null
  readonly box: HTMLElement
  readonly random?: () => number
}

const stillness = "(prefers-reduced-motion: reduce)"
const watchStillness = (changed: () => void) => {
  const query = window.matchMedia(stillness)
  query.addEventListener("change", changed)
  return () => query.removeEventListener("change", changed)
}
const wantsStill = () => window.matchMedia(stillness).matches

const wordPause = 420
const dreamPause = 900
const nameStart = 170
const nameStep = 150
const pastedLength = 4

const springs = { "--dream-soft": curves.soft, "--dream-loose": curves.loose } as CSSProperties

function useSerif(): { readonly ready: boolean; readonly fonts: number } {
  const [serif, setSerif] = useState({ ready: false, fonts: 0 })
  useEffect(() => {
    const enough = setTimeout(() => setSerif((now) => ({ ...now, ready: true })), serifWait)
    let watching = true
    void loadSerif().then(() => {
      clearTimeout(enough)
      if (!watching) return
      forgetWidths()
      setSerif((now) => ({ ready: true, fonts: now.fonts + 1 }))
    })
    return () => {
      watching = false
      clearTimeout(enough)
    }
  }, [])
  return serif
}

export default function Dreamscape({ ref, text, headline, box, random = Math.random }: DaydreamProps) {
  const still = useSyncExternalStore(watchStillness, wantsStill)
  const { ready, fonts } = useSerif()
  const [story, dispatch] = useReducer(tell, quietStory)
  const sky = useRef<HTMLDivElement>(null)
  const world = useRef<HTMLDivElement>(null)
  const space = useRef<Space>(undefined)
  const caret = useRef({ x: 0, y: 0 })
  const dreamed = useRef<number>(undefined)
  const { christmas } = useChristmas()
  const { mode, slides, homes } = story
  const gone = useCallback((id: number) => dispatch({ kind: "gone", id }), [])

  const flip = useEffectEvent((id: number) => {
    const card = world.current?.querySelector<HTMLElement>(`[data-slide="${String(id)}"] [data-part="card"]`)
    const swap = () => dispatch({ kind: "flip", id })
    if (still || card == null) swap()
    else turnCard(card, swap)
  })

  useLayoutEffect(() => {
    if (headline === null) return
    const [skyNow, worldNow] = [sky.current!, world.current!]
    const page = box.parentElement!
    const made = createSpace(worldNow, wantsStill)
    space.current = made
    const settle = () => {
      const { stage, clear } = zoneAround(skyNow, box, headline)
      const ring = ringFor(stage, clear)
      made.place(stage, clear, ring)
      skyNow.parentElement!.style.setProperty("--dream-note-top", `${clear.box.y + clear.box.height + 8}px`)
      dispatch({ kind: "homes", homes: ring.homes })
    }
    settle()
    const sizes = new ResizeObserver(settle)
    sizes.observe(skyNow)
    sizes.observe(box)
    const letGo = followHands({ sky: skyNow, world: worldNow, page, space: made, reduced: wantsStill, flip })
    return () => {
      sizes.disconnect()
      letGo()
      made.stop()
    }
  }, [box, headline])

  useLayoutEffect(() => {
    space.current?.seat(
      slides.map(({ id, seat, entry, phase }) => ({ id, seat, entry, here: phase === "here" })),
      caret.current,
    )
  }, [slides])

  const say = useEffectEvent((now: string) => {
    if (now === story.text) return
    const pasted = Math.abs(now.length - story.text.length) > pastedLength
    const { left, top } = sky.current!.getBoundingClientRect()
    const { x, y } = caretOf(box.querySelector("textarea")!)
    caret.current = { x: x - left, y: y - top }
    space.current?.home()
    dispatch({ kind: "say", text: now, finished: pasted })
  })
  useEffect(() => {
    say(text)
    const pause = setTimeout(() => dispatch({ kind: "say", text, finished: true }), wordPause)
    return () => clearTimeout(pause)
  }, [text])

  const quiet = ready && mode === "asleep" && homes.length > 0 && text.trim() === ""
  const dream = useEffectEvent(() => {
    const pick = nextDream(dreamed.current, christmas === "on", random)
    dreamed.current = pick
    dispatch({ kind: "dream", pick })
  })
  useEffect(() => {
    if (!quiet) return
    const wait = setTimeout(dream, dreamed.current === undefined ? 0 : dreamPause)
    return () => clearTimeout(wait)
  }, [quiet])

  useEffect(() => {
    if (mode !== "dreaming") return
    const words = dreams[dreamed.current! % dreams.length]!.name.split(" ")
    const name = (count: number) => dispatch({ kind: "dream-name", name: words.slice(0, count).join(" ") })
    if (still) return name(words.length)
    const steps = words.slice(1).map((_, index) => setTimeout(() => name(index + 2), nameStart + index * nameStep))
    return () => {
      for (const step of steps) clearTimeout(step)
    }
  }, [mode, still])

  useImperativeHandle(ref, () => ({
    leave() {
      const inLine = slides.toReversed().sort((one, other) => other.seat - one.seat)
      const leavers = inLine.flatMap(({ id, phase }) => {
        const element = world.current?.querySelector<HTMLElement>(`[data-slide="${String(id)}"]`)
        const pose = space.current?.poseOf(id)
        if (phase !== "here" || element == null || pose === undefined) return []
        return [{ element, pose }]
      })
      if (!still) leavePage(sky.current!, leavers)
    },
  }))

  return (
    <div data-daydream={mode} style={springs}>
      <div ref={sky} data-part="sky" aria-hidden="true">
        <div ref={world} data-part="world">
          {slides.map((slide) => (
            <SlideView key={slide.id} slide={slide} still={still} fonts={fonts} onGone={gone} />
          ))}
        </div>
      </div>
      {mode === "following" && slides.length > 0 && <p data-part="note">{daydreamCopy.note}</p>}
    </div>
  )
}
