import type { Hex } from "@airdesign/doom"
import { paintedIcon } from "@airdesign/render"
import { createElement, type ReactNode } from "react"
import { flushSync } from "react-dom"
import { createRoot } from "react-dom/client"

type Artwork = NonNullable<Awaited<ReturnType<typeof paintedIcon>>>

const longSide = 512

const element = ([tag, { key: _key, ...attributes }, children]: Artwork["nodes"][number], key: number): ReactNode =>
  createElement(tag, { ...attributes, key }, children?.map(element))

function svgOf(art: Artwork): string {
  const [, , across = 1, down = 1] = art.viewBox.split(" ").map(Number)
  const scale = longSide / Math.max(across, down)
  const holder = document.createElement("div")
  const root = createRoot(holder)
  flushSync(() =>
    root.render(
      <svg xmlns="http://www.w3.org/2000/svg" width={across * scale} height={down * scale} viewBox={art.viewBox}>
        {art.nodes.map(element)}
      </svg>,
    ),
  )
  const drawn = new XMLSerializer().serializeToString(holder.firstElementChild!)
  root.unmount()
  return drawn
}

export async function iconOf(name: string, tint: string): Promise<Blob> {
  const art = await paintedIcon(name, tint === "" ? undefined : (tint as Hex))
  if (art === null) throw new Error(`no icon ${name}`)
  return art.kind === "line"
    ? new Blob([JSON.stringify(art.nodes)], { type: "application/json" })
    : new Blob([svgOf(art)], { type: "image/svg+xml" })
}
