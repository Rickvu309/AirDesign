import * as doom from "@airdesign/doom"
import { useMemo, useState } from "react"

type AssetUrl = (asset: string, shown?: { readonly w: number; readonly h: number }) => string | undefined

const inFigure = (view: doom.Doom, id: doom.NodeId): boolean => {
  for (let at: doom.NodeId | undefined = id; at !== undefined; at = doom.parentOf(view.nodes.get(at))?.id)
    if (doom.propOf(view.nodes.get(at), "origin")?.block === "figure") return true
  return false
}

export function useHeldFigures(view: doom.Doom, assetUrl: AssetUrl): AssetUrl {
  const [shown] = useState(() => new Map<doom.NodeId, string>())
  return useMemo(() => {
    const held = new Map<string, string>()
    for (const node of view.nodes.values()) {
      const paint = doom.propOf(node, "fills")?.[0]
      if (paint?.kind !== "image" || paint.visible === false || !inFigure(view, node.id)) continue
      const url = paint.asset.startsWith("data:") ? paint.asset : assetUrl(paint.asset)
      if (url !== undefined) shown.set(node.id, url)
      const last = shown.get(node.id)
      if (url === undefined && last !== undefined) held.set(paint.asset, last)
    }
    return held.size === 0 ? assetUrl : (asset, shown) => assetUrl(asset, shown) ?? held.get(asset)
  }, [view, assetUrl, shown])
}
