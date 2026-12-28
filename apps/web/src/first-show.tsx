import { useEffect, useEffectEvent, useState, type ComponentType, type ComponentProps, type ReactNode } from "react"
import { useAccountProfile } from "./account/account-profile"
import type { Editor } from "./editor/editor"
import { handFirstRequest } from "./lib/first-request"
import type { ShowtimeProps } from "./showtime/showtime"

type OpenOptions = NonNullable<ComponentProps<typeof Editor>["open"]>
type Made = NonNullable<OpenOptions["made"]>
export type FirstFile = { readonly open?: OpenOptions; readonly onFirstFile?: () => void }

const showPaths: ReadonlySet<string> = new Set(["/", "/all", "/recents", "/aira"])
const longestLoad = 8_000
const theatre = () => import("./showtime/showtime").then((module) => module.Showtime)

function ShowWhenLoaded({ load = theatre, ...props }: ShowtimeProps & { readonly load?: typeof theatre }) {
  const [Show, setShow] = useState<ComponentType<ShowtimeProps>>()
  const giveUp = useEffectEvent(props.onBroken)
  const start = useEffectEvent(load)
  useEffect(() => {
    let waiting = true
    const settle = (next: () => void) => {
      if (waiting) next()
      waiting = false
      clearTimeout(timer)
    }
    const timer = setTimeout(() => settle(giveUp), longestLoad)
    start().then(
      (loaded) => settle(() => setShow(() => loaded)),
      () => settle(giveUp),
    )
    return () => settle(() => undefined)
  }, [])
  return Show === undefined ? <main className="min-h-dvh bg-[var(--stage)]" /> : <Show {...props} />
}

function once(run: Made): Made {
  let done = false
  return (deck) => {
    if (!done) run(deck)
    done = true
  }
}

export function FirstShow({
  path,
  wide,
  navigate,
  load,
  children,
}: {
  readonly path: string
  readonly wide: boolean
  readonly navigate: (path: string) => void
  readonly load?: typeof theatre
  readonly children: (first: FirstFile) => ReactNode
}) {
  const profile = useAccountProfile()
  const nameless = profile?.nameless
  const [playing, setPlaying] = useState<"name" | "topic" | "before" | "over">("before")
  const [made, setMade] = useState<Made>()
  if (playing === "before" && nameless !== undefined && wide && showPaths.has(path)) setPlaying("name")
  const on = playing === "name" || playing === "topic"
  if (on && !wide) setPlaying("over")
  const leave = (otherwise: string) => {
    setPlaying("over")
    if (nameless === undefined && made === undefined) navigate(otherwise)
  }
  const replay = () => {
    if (profile?.name == null) return navigate("/s")
    setMade(undefined)
    setPlaying("topic")
  }
  const app = nameless ?? children({ onFirstFile: replay, ...(made === undefined ? {} : { open: { made } }) })
  return (
    <>
      {on && made === undefined ? null : app}
      {on ? (
        <ShowWhenLoaded
          {...(load === undefined ? {} : { load })}
          name={playing === "topic" ? (profile?.name ?? undefined) : undefined}
          onName={(name) => profile?.save(name)}
          onTopic={(words, opened) => {
            handFirstRequest(words)
            setMade(() => once(opened))
            navigate("/s")
          }}
          onSkip={() => leave("/all")}
          onEnd={() => leave("/all")}
          onBroken={() => leave(playing === "topic" ? "/s" : "/all")}
        />
      ) : null}
    </>
  )
}
