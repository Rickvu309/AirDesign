import * as doom from "@airdesign/doom"
import { useMemo, useRef } from "react"
import { useIcons } from "./icon-nodes.js"
import { type AssetUrl, PaintLayers } from "./node-fills.js"
import { MaskedChildren } from "./mask-layers.js"
import { NodeArt, holds, type NodeHost } from "./node-art.js"
import { deckLocale, hasPendingText, useDoomMeasure } from "./doom-layout.js"

type Resolved = doom.Resolved

const noAssets: AssetUrl = () => undefined

function iconNames(nodes: readonly Resolved[]): readonly string[] {
  return nodes.flatMap((node) => [
    ...(node.geometry?.kind === "icon" ? [node.geometry.name] : []),
    ...iconNames(node.children),
  ])
}

export function SlidePaint(props: {
  readonly nodes: readonly Resolved[]
  readonly background: readonly doom.ResolvedPaint[]
  readonly size: { readonly w: number; readonly h: number }
  readonly width: number
  readonly assetUrl?: AssetUrl
  readonly waiting?: string
  readonly host?: NodeHost
  readonly iconsReady?: boolean
  readonly fontsPending?: boolean
}) {
  const { size, width, waiting, host, iconsReady, fontsPending } = props
  const assetUrl = props.assetUrl ?? noAssets
  const scale = width / size.w
  return (
    <div
      data-doom-slide=""
      data-slide-paint=""
      data-fonts-pending={fontsPending ? "" : undefined}
      style={{ position: "relative", width, height: size.h * scale, overflow: "hidden" }}
    >
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: size.w,
          height: size.h,
          transform: `scale(${String(scale)})`,
          transformOrigin: "0 0",
        }}
      >
        <div style={{ position: "absolute", inset: 0 }}>
          <PaintLayers fills={props.background} assetUrl={assetUrl} />
        </div>
        <MaskedChildren
          nodes={props.nodes}
          render={(node) => (
            <NodeArt
              key={node.id}
              node={node}
              assetUrl={assetUrl}
              {...(waiting === undefined ? {} : { waiting })}
              host={host !== undefined && holds(node, host.id) ? host : undefined}
              iconsReady={iconsReady}
            />
          )}
        />
      </div>
    </div>
  )
}

function gather(value: doom.Doom, id: doom.NodeId, into: unknown[]): void {
  into.push(value.nodes.get(id))
  const children = value.children.get(id)
  into.push(children)
  for (const child of children ?? []) gather(value, child, into)
}

function slideSignature(value: doom.Doom, slide: doom.NodeId): readonly unknown[] {
  const signature: unknown[] = [deckLocale(value)]
  for (const node of value.nodes.values())
    if (node.type === "deck") {
      signature.push(node)
      break
    }
  gather(value, slide, signature)
  return signature
}

type HeldView = { readonly view: doom.Doom; readonly slide: doom.NodeId; readonly signature: readonly unknown[] }

function keptView(held: HeldView | null | undefined, value: doom.Doom, slide: doom.NodeId): HeldView {
  const signature = slideSignature(value, slide)
  if (
    held === null ||
    held === undefined ||
    held.slide !== slide ||
    held.signature.length !== signature.length ||
    held.signature.some((each, at) => each !== signature[at])
  )
    return { view: value, slide, signature }
  return held
}

export function sameSlideView(held: doom.Doom, next: doom.Doom, slide: doom.NodeId): boolean {
  if (held === next) return true
  const before = slideSignature(held, slide)
  const after = slideSignature(next, slide)
  return before.length === after.length && before.every((each, at) => each === after[at])
}

function useSlideView(value: doom.Doom, slide: doom.NodeId): doom.Doom {
  const held = useRef<HeldView | null>(null)
  held.current = keptView(held.current, value, slide)
  return held.current.view
}

export function useSlideViews(value: doom.Doom, slides: readonly doom.NodeId[]): readonly doom.Doom[] {
  const held = useRef(new Map<doom.NodeId, HeldView>())
  return useMemo(() => {
    const kept = slides.map((slide) => keptView(held.current.get(slide), value, slide))
    held.current = new Map(kept.map((each) => [each.slide, each]))
    return kept.map((each) => each.view)
  }, [value, slides])
}

export function useDoomSlide(
  live: doom.Doom,
  slide: doom.NodeId,
  priority = 0,
): {
  readonly nodes: readonly Resolved[] | null
  readonly background: readonly doom.ResolvedPaint[]
  readonly ready: boolean
  readonly fontsReady: boolean
  readonly measure: doom.Measure
} {
  const value = useSlideView(live, slide)
  const measure = useDoomMeasure(value, slide, priority)
  const nodes = useMemo(() => doom.resolveSlide(value, slide, measure), [value, slide, measure])
  const iconsReady = useIcons(nodes === null ? [] : iconNames(nodes))
  const background = useMemo(() => doom.slideBackground(value, slide), [value, slide])
  const fontsReady = nodes !== null && !nodes.some(hasPendingText)
  return { nodes, background, ready: nodes !== null && iconsReady, fontsReady, measure }
}

export function DoomSlide(props: {
  readonly doom: doom.Doom
  readonly slide: doom.NodeId
  readonly width: number
  readonly assetUrl?: AssetUrl
  readonly waiting?: string
}) {
  const { nodes, background, ready, fontsReady } = useDoomSlide(props.doom, props.slide)
  const { size } = doom.deckOf(props.doom)
  const { width, assetUrl, waiting } = props
  const paint = useMemo(
    () => (
      <SlidePaint
        nodes={nodes ?? []}
        background={background}
        size={size}
        width={width}
        {...(assetUrl === undefined ? {} : { assetUrl })}
        {...(waiting === undefined ? {} : { waiting })}
        iconsReady={ready}
      />
    ),
    [nodes, background, size, width, assetUrl, waiting, ready],
  )
  return <div data-fonts-pending={ready && fontsReady ? undefined : ""}>{paint}</div>
}
