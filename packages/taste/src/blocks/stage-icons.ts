import type { ZonePart } from "./zone-layout.js"

export function headingIcons(parts: readonly ZonePart[]) {
  const shared = (stage: string) => {
    const icons = new Set(parts.filter(({ layer }) => layer.trim() === stage).map(({ icon = "" }) => icon.trim()))
    return icons.size === 1 ? [...icons][0]! : ""
  }
  const icons = new Map(parts.map(({ layer }) => [layer.trim(), shared(layer.trim())]))
  return {
    parts: parts.map((part) => (icons.get(part.layer.trim()) === "" ? part : { ...part, icon: "" })),
    icons,
  }
}
