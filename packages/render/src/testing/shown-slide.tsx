import type * as doom from "@airdesign/doom"
import { type ReactNode, useEffect } from "react"
import { createRoot } from "react-dom/client"
import { SlidePaint, useDoomSlide } from "../doom-slide.js"
import type { AssetUrl } from "../node-fills.js"

type Painted = {
  readonly nodes: readonly doom.Resolved[]
  readonly background: readonly doom.ResolvedPaint[]
}
type Wish = {
  readonly name: string
  readonly size: { readonly w: number; readonly h: number }
  readonly width: number
  readonly assetUrl: AssetUrl
  readonly tell: (painted: Painted) => void
}

function Framed({
  name,
  whole,
  children,
}: Pick<Wish, "name"> & { readonly whole: boolean; readonly children: ReactNode }) {
  return (
    <div data-shown-slide={whole ? name : undefined} style={{ position: "fixed", left: 0, top: 0, zIndex: 9 }}>
      {children}
    </div>
  )
}

function Deck({ deck, slide, name, tell, ...look }: Wish & { readonly deck: doom.Doom; readonly slide: doom.NodeId }) {
  const { nodes, background, ready, fontsReady } = useDoomSlide(deck, slide)
  const whole = ready && fontsReady && nodes !== null
  useEffect(() => {
    if (whole) tell({ nodes, background })
  })
  return (
    <Framed name={name} whole={whole}>
      <SlidePaint nodes={nodes ?? []} background={background} iconsReady={ready} {...look} />
    </Framed>
  )
}

function Layers({ painted, name, tell, ...look }: Wish & { readonly painted: Painted }) {
  useEffect(() => {
    tell(painted)
  })
  return (
    <Framed name={name} whole>
      <SlidePaint {...painted} {...look} />
    </Framed>
  )
}

export function shownSlides(host: HTMLElement) {
  const root = createRoot(host)
  return {
    deck: (wish: Parameters<typeof Deck>[0]) => {
      root.render(<Deck key={wish.name} {...wish} />)
    },
    layers: (wish: Parameters<typeof Layers>[0]) => {
      root.render(<Layers key={wish.name} {...wish} />)
    },
  }
}
