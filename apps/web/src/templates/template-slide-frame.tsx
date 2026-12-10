import type * as doom from "@airdesign/doom"
import { DoomSlide } from "@airdesign/render"
import { useEffect, useRef, useState } from "react"
import { cn } from "@/lib/class-names"

export function TemplateSlideFrame({
  view,
  slide,
  className,
  rounded = "rounded-[var(--shape-control)]",
  assetUrl,
}: {
  readonly view: doom.Doom
  readonly slide: doom.NodeId
  readonly className?: string
  readonly rounded?: string
  readonly assetUrl?: ((asset: string) => string | undefined) | undefined
}) {
  const host = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)

  useEffect(() => {
    const node = host.current
    if (node === null) return
    const update = () => {
      const next = Math.floor(node.clientWidth)
      if (next > 0) setWidth(next)
    }
    update()
    const observer = new ResizeObserver(update)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])

  return (
    <div
      ref={host}
      className={cn(
        "relative aspect-video w-full overflow-hidden bg-white outline-1 -outline-offset-1 outline-black/10",
        rounded,
        className,
      )}
    >
      {width > 0 ? (
        <DoomSlide doom={view} slide={slide} width={width} {...(assetUrl === undefined ? {} : { assetUrl })} />
      ) : null}
    </div>
  )
}
