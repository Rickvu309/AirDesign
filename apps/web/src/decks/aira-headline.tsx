import { useEffect, useEffectEvent, useMemo, useRef } from "react"
import { useChristmas } from "@/christmas/season"
import { SparkIcon } from "@/components/ui/editor-icons"
import { productCopy } from "@/copy/product-copy"
import { playShow } from "@/decks/aira-show/play"
import "./aira-headline.css"

const wantsMotion = () => window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches === true

export function AiraHeadline({
  still,
  onRest,
}: {
  readonly still: boolean
  readonly onRest: (headline: HTMLElement) => void
}) {
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const words = useRef<HTMLHeadingElement>(null)
  const picture = useRef<HTMLDivElement>(null)
  const show = useRef<ReturnType<typeof playShow>>(null)
  const { dressing } = useChristmas()
  const costume = useMemo(() => dressing?.makeCostume(), [dressing])
  const worn = useEffectEvent(() => costume)
  const rest = useEffectEvent(() => onRest((root.current?.hasAttribute("data-showing") ? picture : words).current!))
  useEffect(() => {
    if (still) show.current?.stop()
    if (still || !root.current || !canvas.current || !picture.current || !wantsMotion()) {
      rest()
      return
    }
    show.current = playShow(
      { root: root.current, canvas: canvas.current, picture: picture.current },
      () => rest(),
      () => worn(),
    )
  }, [still])
  useEffect(() => () => show.current?.close(), [])
  useEffect(() => show.current?.redraw(), [costume])
  return (
    <div ref={root} data-aira-headline className="relative z-1 flex w-full flex-col items-center">
      <span data-hat="aira" className="text-primary">
        <SparkIcon size={40} />
      </span>
      <h1
        ref={words}
        className="mt-6 mb-9 text-center text-[length:min(var(--type-display),8cqw)] leading-[var(--leading-display)] font-semibold tracking-[-0.035em] whitespace-nowrap text-foreground max-md:text-[length:min(var(--type-title),8cqw)]"
      >
        {productCopy.storyHeadline}
      </h1>
      <div ref={picture} aria-hidden data-headline-picture />
      <canvas ref={canvas} aria-hidden data-headline-show />
    </div>
  )
}
