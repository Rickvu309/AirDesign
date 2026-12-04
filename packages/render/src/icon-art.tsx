import type * as doom from "@airdesign/doom"
import type { CSSProperties, ReactNode } from "react"
import type { IconArtwork, IconNode } from "./icon-nodes.js"

type Resolved = doom.Resolved

const corner: CSSProperties = { position: "absolute", left: 0, top: 0 }

function LineArt({ node, nodes }: { readonly node: Resolved; readonly nodes: readonly IconNode[] }) {
  const { w, h } = node.box
  const paint = node.strokes[0]
  const weight = node.stroke?.weight ?? 2
  const side = Math.max(1, Math.min(w, h))
  if (paint === undefined || paint.kind !== "solid") return null
  const element = ([tag, attributes, children]: IconNode, key: number): ReactNode => {
    const { key: _key, ...rest } = attributes
    const Tag = tag as "path"
    return (
      <Tag key={key} {...(rest as object)}>
        {children?.map(element)}
      </Tag>
    )
  }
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

export function IconArt({ node, artwork }: { readonly node: Resolved; readonly artwork: IconArtwork | null }) {
  if (artwork === null)
    return <div data-icon-missing="" style={{ ...corner, width: "100%", height: "100%", background: "var(--line)" }} />
  return artwork.kind === "line" ? (
    <LineArt node={node} nodes={artwork.nodes} />
  ) : (
    <artwork.Art node={node} viewBox={artwork.viewBox} nodes={artwork.nodes} />
  )
}
