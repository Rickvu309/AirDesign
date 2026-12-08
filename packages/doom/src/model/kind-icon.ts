import type { KindRecord } from "./kinds.js"
import { matching, object } from "./read-kit.js"

export const iconName = (icon: string): string => (icon.includes("/") ? icon : `lucide/${icon}`)

export const lineIcon = (icon: string): boolean => iconName(icon).startsWith("lucide/")

export const iconKind = {
  geometry: object({ name: matching(/^[a-z0-9-]+\/[a-z0-9-]+$/, 80) }),
  fields: ["icon", "stroke", "strokeWidth"] as const,
  ownArt: true,
  insert: (kit) => {
    const { look } = kit
    if (look.icon === undefined) return kit.refuse("icon", "missing", { code: "named-icon" })
    const area = kit.area()
    const defaults = kit.defaults()
    const side = Math.min(defaults.iconSide, area.w, area.h)
    const box = kit.box({ ...area, w: side }, side)
    const weight = Math.max(defaults.strokeWeight, Math.round(Math.min(box.w, box.h) / kit.placement.iconStrokeDivisor))
    const name = iconName(look.icon)
    const styled = lineIcon(name)
      ? { ...look, stroke: look.stroke ?? "accent1", strokeWidth: look.strokeWidth ?? weight }
      : look
    return { look: styled, box, geometry: { name } }
  },
  update: (geometry, look) => {
    if (look.icon === undefined) return {}
    const name = iconName(look.icon)
    const line = lineIcon(name)
    const restroke = look.stroke === undefined && line !== lineIcon(geometry.name)
    return { geometry: { name }, ...(restroke ? { look: { stroke: line ? "accent1" : "none" } } : {}) }
  },
} satisfies KindRecord<{ readonly name: string }>
