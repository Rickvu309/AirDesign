import { inKindTable, type Resolved } from "@airdesign/doom"
import { createElement, type ReactNode } from "react"
import { renderToStaticMarkup } from "react-dom/server"
import { paintedIcon, type IconNode } from "./icon-nodes.js"

const element = ([tag, { key: _key, ...attributes }, children]: IconNode, key: number): ReactNode =>
  createElement(tag, { ...attributes, key }, children?.map(element))

export async function iconSvg(node: Resolved): Promise<string | null> {
  if (!inKindTable(node.geometry)) return null
  const { w, h } = node.box
  const paint = node.strokes[0]
  const tint = paint?.kind === "solid" ? paint : undefined
  const art = await paintedIcon(node.geometry.name, tint?.color)
  if (art === null || (art.kind === "line" && tint === undefined)) return null
  const opacity = tint === undefined || tint.opacity === 1 ? undefined : tint.opacity
  const line = {
    fill: "none",
    stroke: tint?.color,
    strokeOpacity: opacity,
    strokeWidth: ((node.stroke?.weight ?? 2) * 24) / Math.max(1, Math.min(w, h)),
    strokeLinecap: "round",
    strokeLinejoin: "round",
  } as const
  const frame = { xmlns: "http://www.w3.org/2000/svg", width: w, height: h, viewBox: art.viewBox }
  return renderToStaticMarkup(
    createElement(
      "svg",
      { ...frame, preserveAspectRatio: "xMidYMid meet", ...(art.kind === "line" ? line : { opacity }) },
      art.nodes.map(element),
    ),
  )
}
