import * as doom from "@airdesign/doom"
import { useEffect, useSyncExternalStore } from "react"
import { toast } from "@/components/ui/toast"
import { fitWidth, slideTop, type CanvasEdges, type SlideSize } from "@/editing/canvas-zoom"
import { useHeldFigures } from "@/editing/use-held-figures"
import { editorFileCopy } from "@/copy/editor-copy"
import { templateCopy, templateFileCopy } from "@/copy/template-copy"
import { cn } from "@/lib/class-names"
import { SlideSidebar, type SlideStrip } from "../slide-list/index"
import { slideFrame } from "./slide-frame"
import { Thumb } from "../deck-session/index"
import { useSlideLive, type EditorClient } from "../deck-session/index"
import { useOpenProduct } from "@/lib/open-product"

export function useViewOnly(client: Pick<EditorClient, "role" | "lost" | "subscribe">, forced?: boolean) {
  const product = useOpenProduct()
  const role = useSyncExternalStore(client.subscribe, client.role)
  const lost = useSyncExternalStore(client.subscribe, client.lost)
  useEffect(() => {
    if (lost > 0) toast.refusal(templateFileCopy[product].demoted, { id: `deck-demoted-${String(lost)}` })
  }, [lost])
  return {
    viewOnly: forced === true || (role !== "owner" && role !== "can-edit"),
    viewer: forced === true || role === "can-view",
  }
}

export function ViewOnlyMark({ shown }: { readonly shown: boolean }) {
  if (!shown) return null
  return (
    <span className="px-2 text-[length:var(--type-caption)] text-muted-foreground" data-view-only>
      {templateCopy.viewOnly}
    </span>
  )
}

export function ViewedSidebar({
  title,
  strip,
  slides,
  onSlide,
}: {
  readonly title: string
  readonly strip: SlideStrip
  readonly slides: readonly doom.NodeId[]
  readonly onSlide: (slide: doom.NodeId) => void
}) {
  const onSelect = (index: number) => {
    const slide = slides[index]
    if (slide !== undefined) onSlide(slide)
  }
  const { count, slideIds, current, skipped, size, live, thumb, say } = strip
  return (
    <SlideSidebar
      title={title}
      strip={{
        count,
        slideIds,
        current,
        onSelect,
        size,
        live,
        thumb,
        ...(skipped === undefined ? {} : { skipped }),
        ...(say === undefined ? {} : { say }),
      }}
    />
  )
}

export function ViewedSlide({
  client,
  slide,
  slideNumber,
  room,
  canvas,
  assetUrl,
}: {
  readonly client: EditorClient
  readonly slide: doom.NodeId
  readonly slideNumber: number
  readonly room: SlideSize
  readonly canvas: SlideSize & CanvasEdges
  readonly assetUrl: (asset: string) => string | undefined
}) {
  const product = useOpenProduct()
  const view = useSlideLive(client, slide)
  const paintUrl = useHeldFigures(view, assetUrl)
  const { size } = doom.deckOf(view)
  const width = fitWidth(room, { width: size.w, height: size.h })
  const height = (width * size.h) / size.w
  const top = slideTop({ height: canvas.height, head: canvas.head, overlay: canvas.overlay, slide: height })
  return (
    <div
      className="absolute inset-0 overflow-hidden bg-canvas"
      role="img"
      aria-label={editorFileCopy[product].canvas}
      data-viewed-slide={slide}
    >
      <div className="absolute" style={{ left: (canvas.width - width) / 2, top, width, height }} data-slide-wrapper="">
        <span
          className="absolute inset-x-0 bottom-full mb-3 text-[length:var(--type-dense)] text-quiet"
          data-slide-label=""
        >
          {slideNumber}
        </span>
        <div className={cn("absolute inset-0 overflow-hidden bg-white", slideFrame)} data-slide-box="">
          <Thumb view={view} slide={slide} width={width} assetUrl={paintUrl} />
        </div>
      </div>
    </div>
  )
}
