import type * as doom from "@airdesign/doom"
import { useId, type CSSProperties, type ReactNode } from "react"
import type { IconArtwork, IconNode, PackArtwork } from "./icon-nodes.js"

type Resolved = doom.Resolved

const corner: CSSProperties = { position: "absolute", left: 0, top: 0 }

const element = ([tag, attributes, children]: IconNode, key: number): ReactNode => {
  const { key: _key, ...rest } = attributes
  const Tag = tag as "path"
  return (
    <Tag key={key} {...(rest as object)}>
      {children?.map(element)}
    </Tag>
  )
}

function LineArt({ node, nodes }: { readonly node: Resolved; readonly nodes: readonly IconNode[] }) {
  const { w, h } = node.box
  const paint = node.strokes[0]
  const weight = node.stroke?.weight ?? 2
  const side = Math.max(1, Math.min(w, h))
  if (paint === undefined || paint.kind !== "solid") return null
  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 24 24"
      preserveAspectRatio="xMidYMid meet"
      fill="none"
      stroke={paint.color}
      strokeOpacity={paint.opacity === 1 ? undefined : paint.opacity}
      strokeWidth={(weight * 24) / side}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={corner}
    >
      {nodes.map(element)}
    </svg>
  )
}

function PackArt({ node, artwork }: { readonly node: Resolved; readonly artwork: PackArtwork }) {
  const { w, h } = node.box
  const scope = `${useId().replace(/[^\w-]/g, "")}-`
  const paint = node.strokes[0]
  const tint = paint?.kind === "solid" ? paint : undefined
  return (
    <svg
      width={w}
      height={h}
      viewBox={artwork.viewBox}
      preserveAspectRatio="xMidYMid meet"
      fill={tint?.color}
      opacity={tint === undefined || tint.opacity === 1 ? undefined : tint.opacity}
      style={corner}
    >
      {artwork.paint(artwork.nodes, scope, tint?.color).map(element)}
    </svg>
  )
}

export function IconArt({ node, artwork }: { readonly node: Resolved; readonly artwork: IconArtwork | null }) {
  if (artwork === null)
    return <div data-icon-missing="" style={{ ...corner, width: "100%", height: "100%", background: "var(--line)" }} />
  return artwork.kind === "line" ? (
    <LineArt node={node} nodes={artwork.nodes} />
  ) : (
    <PackArt node={node} artwork={artwork} />
  )
}
