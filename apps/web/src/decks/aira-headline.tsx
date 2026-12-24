import { useEffect, useRef } from "react"
import { SparkIcon } from "@/components/ui/editor-icons"
import { productCopy } from "@/copy/product-copy"
import { playShow } from "@/decks/aira-show/play"
import "./aira-headline.css"

const wantsMotion = () => window.matchMedia?.("(prefers-reduced-motion: no-preference)").matches === true

export function AiraHeadline({ still }: { readonly still: boolean }) {
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const show = useRef<ReturnType<typeof playShow>>(null)
  useEffect(() => {
    if (still) {
      show.current?.stop()
      return
    }
    if (!root.current || !canvas.current || !wantsMotion()) return
    show.current = playShow({ root: root.current, canvas: canvas.current })
  }, [still])
  useEffect(() => () => show.current?.close(), [])
  return (
    <div ref={root} data-aira-headline className="relative z-1 flex w-full flex-col items-center">
      <span className="text-primary">
        <SparkIcon size={40} />
      </span>
      <h1 className="mt-6 mb-9 text-center text-[length:min(var(--type-display),8cqw)] leading-[var(--leading-display)] font-semibold tracking-[-0.035em] whitespace-nowrap text-foreground max-md:text-[length:min(var(--type-title),8cqw)]">
        {productCopy.storyHeadline}
      </h1>
      <canvas ref={canvas} aria-hidden data-headline-show />
    </div>
  )
}
