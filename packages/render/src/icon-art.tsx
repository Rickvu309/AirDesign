import type * as doom from "@airdesign/doom"
import { useId, type CSSProperties, type ReactNode } from "react"
import { iconNodes, useIcons, type IconArtwork, type IconNode, type PackArtwork } from "./icon-nodes.js"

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

type Line = {
  readonly w: number
  readonly h: number
  readonly color: string
  readonly opacity: number
  readonly weight: number
  readonly nodes: readonly IconNode[]
  readonly style?: CSSProperties
}

function LineArt({ w, h, color, opacity, weight, nodes, style }: Line) {
  const side = Math.max(1, Math.min(w, h))
  return (
    <svg
      width={w}
      height={h}
      viewBox="0 0 24 24"
      preserveAspectRatio="xMidYMid meet"
      fill="none"
      stroke={color}
      strokeOpacity={opacity === 1 ? undefined : opacity}
      strokeWidth={(weight * 24) / side}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
    >
      {nodes.map(element)}
    </svg>
  )
}

type Pack = {
  readonly w: number
  readonly h: number
  readonly tint?: { readonly color: doom.Hex; readonly opacity: number } | undefined
  readonly artwork: PackArtwork
  readonly style?: CSSProperties
}

function PackArt({ w, h, tint, artwork, style }: Pack) {
  const scope = `${useId().replace(/[^\w-]/g, "")}-`
  return (
    <svg
      width={w}
      height={h}
      viewBox={artwork.viewBox}
      preserveAspectRatio="xMidYMid meet"
      fill={tint?.color}
      opacity={tint === undefined || tint.opacity === 1 ? undefined : tint.opacity}
      style={style}
    >
      {artwork.paint(artwork.nodes, scope, tint?.color).map(element)}
    </svg>
  )
}

export function IconArt({ node, artwork }: { readonly node: Resolved; readonly artwork: IconArtwork | null }) {
  if (artwork === null)
    return <div data-icon-missing="" style={{ ...corner, width: "100%", height: "100%", background: "var(--line)" }} />
  const { w, h } = node.box
  const paint = node.strokes[0]
  const solid = paint?.kind === "solid" ? paint : undefined
  if (artwork.kind === "pack") return <PackArt w={w} h={h} tint={solid} artwork={artwork} style={corner} />
  if (solid === undefined) return null
  return (
    <LineArt
      w={w}
      h={h}
      color={solid.color}
      opacity={solid.opacity}
      weight={node.stroke?.weight ?? 2}
      nodes={artwork.nodes}
      style={corner}
    />
  )
}

const lucideStroke = 2

export function IconPreview({ name, size }: { readonly name: string; readonly size: number }) {
  useIcons([name])
  const artwork = iconNodes(name)
  if (artwork === undefined || artwork === null)
    return <span aria-hidden="true" style={{ display: "block", width: size, height: size }} />
  return artwork.kind === "pack" ? (
    <PackArt w={size} h={size} artwork={artwork} />
  ) : (
    <LineArt
      w={size}
      h={size}
      color="currentColor"
      opacity={1}
      weight={(lucideStroke * size) / 24}
      nodes={artwork.nodes}
    />
  )
}
