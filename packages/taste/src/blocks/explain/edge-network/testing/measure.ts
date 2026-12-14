import { isText, type Layer } from "../../../../testing/layers.js"

const madridInk = new Map([
  ["Source Sans 3 SemiBold", 720 / 1000],
  ["IBM Plex Sans SemiBold", 758 / 1000],
  ["Inter SemiBold", 1521 / 2048],
  ["Geist SemiBold", 731 / 1000],
])

export const edgeNetwork = {
  "edge-network-element-name-ink": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const name = layers.find(({ name }) => name === "Place: Madrid")
    if (name === undefined || !isText(name) || name.chars.split("\n")[0] !== "Madrid") return []
    const ink = madridInk.get(name.fontFamily ?? "")
    return ink === undefined ? [] : [name.fontSize * ink * Math.min(1920 / slide.w, 1080 / slide.h)]
  },
  "edge-network-sampled-gap": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const leg = layers.find(({ name }) => name === "Leg: Warsaw to Berlin")
    return leg === undefined ? [] : [Math.hypot(leg.box.w, leg.box.h) * Math.min(1920 / slide.w, 1080 / slide.h)]
  },
  "edge-network-zone-inset": (layers: readonly Layer[], slide: { readonly w: number; readonly h: number }) => {
    const map = layers.find(({ name }) => name === "Map background")
    const coast = layers.find(({ name }) => name === "Region: France (FRA)")
    if (map === undefined || coast === undefined) return []
    return [(coast.box.y - map.box.y) * Math.min(1920 / slide.w, 1080 / slide.h)]
  },
}
