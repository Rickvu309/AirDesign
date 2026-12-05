import { presentFoldPath, presentMediaPath, presentRoutes } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { EditorIcon } from "@/components/ui/editor-icons"
import { presentCopy } from "@/copy/present-copy"
import { composing } from "@/lib/composing"
import { DeckPresentLayer, useDeckPresent } from "./deck-present"
import { Thumb } from "./thumb"

export type PresentedDeck = { readonly name: string; readonly view: doom.Doom }

export async function readPresented(token: string): Promise<PresentedDeck | undefined> {
  try {
    const response = await fetch(presentFoldPath(token), { headers: { accept: "application/json" } })
    const answer = presentRoutes.fold.result(await response.json())
    const view = answer.ok ? doom.readFold(answer.fold) : undefined
    return answer.ok && view !== undefined ? { name: answer.name, view } : undefined
  } catch {
    return undefined
  }
}

const hashed = /^[0-9a-f]{64}$/

function PresentMissing({ text }: { readonly text: string }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-stage px-4 text-center" data-present-page="missing">
      <p className="text-[length:var(--type-body)] text-[var(--white-80)]">{text}</p>
    </main>
  )
}

function StageSlide({
  view,
  slide,
  assetUrl,
}: {
  readonly view: doom.Doom
  readonly slide: doom.NodeId
  readonly assetUrl: (asset: string) => string | undefined
}) {
  const host = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(0)
  useEffect(() => {
    const node = host.current
    if (node === null) return
    const measure = () => setWidth(Math.floor(node.clientWidth))
    measure()
    if (typeof ResizeObserver !== "function") return
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={host} className="size-full">
      {width > 0 ? <Thumb view={view} slide={slide} width={width} assetUrl={assetUrl} /> : null}
    </div>
  )
}

export function PresentStage({ token, deck }: { readonly token: string; readonly deck: PresentedDeck }) {
  const { view, name } = deck
  const slides = doom.slidesOf(view).map((slide) => slide.id)
  const [played, setPlayed] = useState(false)
  const present = useDeckPresent(view, slides, 0, () => setPlayed(true))
  const size = doom.deckOf(view).size
  const assetUrl = (asset: string) => (hashed.test(asset) ? presentMediaPath(token, asset) : undefined)
  const idle = present.show === null
  useEffect(() => {
    if (!idle) return
    function listen(event: KeyboardEvent) {
      if (composing(event) || (event.key !== "Enter" && event.key !== " ")) return
      if (event.target instanceof HTMLElement && event.target.closest("button") !== null) return
      event.preventDefault()
      present.start(0)
    }
    window.addEventListener("keydown", listen)
    return () => window.removeEventListener("keydown", listen)
  })
  const first = slides[0]
  if (first === undefined) return <PresentMissing text={presentCopy.empty} />
  return (
    <main
      className="flex min-h-dvh flex-col items-center justify-center bg-stage px-4 py-6 text-[var(--white-80)] md:px-12"
      data-present-page="stage"
      inert={!idle}
    >
      <div
        className="flex w-full flex-col gap-5"
        style={{ maxWidth: `calc((100dvh - 10rem) * ${String(size.w / size.h)})` }}
      >
        <div
          aria-hidden="true"
          className="w-full cursor-pointer overflow-hidden rounded-[var(--shape-card)] bg-[var(--background)] outline-none"
          style={{ aspectRatio: `${String(size.w)} / ${String(size.h)}` }}
          onClick={() => present.start(0)}
        >
          <StageSlide view={view} slide={first} assetUrl={assetUrl} />
        </div>
        <div className="flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="truncate text-[length:var(--type-title)] font-medium text-[var(--background)]">{name}</h1>
            <p className="text-[length:var(--type-dense)] text-[var(--stage-quiet)] tabular-nums">
              {presentCopy.slides(slides.length)}
            </p>
          </div>
          <Button
            type="button"
            variant="signature"
            size="dialog"
            className="shrink-0 gap-2"
            onClick={() => present.start(0)}
            data-present-play
          >
            <EditorIcon name="play" size={16} />
            {played ? presentCopy.playAgain : presentCopy.play}
          </Button>
        </div>
      </div>
      <DeckPresentLayer present={present} title={name} view={view} slides={slides} size={size} assetUrl={assetUrl} />
    </main>
  )
}

export function PresentPage({ token }: { readonly token: string }) {
  const [deck, setDeck] = useState<PresentedDeck | "loading" | "missing">("loading")
  useEffect(() => {
    let live = true
    void readPresented(token).then((found) => {
      if (live) setDeck(found ?? "missing")
    })
    return () => {
      live = false
    }
  }, [token])
  useEffect(() => {
    if (typeof deck === "object") document.title = deck.name
  }, [deck])
  if (deck === "missing") return <PresentMissing text={presentCopy.missing} />
  if (deck === "loading") return <main className="min-h-dvh bg-stage" data-present-page="loading" />
  return <PresentStage token={token} deck={deck} />
}
