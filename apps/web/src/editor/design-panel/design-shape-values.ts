import * as doom from "@airdesign/doom"

export type ShownShape = { readonly preset: string; readonly adjust: Readonly<Record<string, number>> }

const isPreset = (name: string): boolean => doom.shapeNames.includes(name)

export function shownShape(geometry: doom.Geometry | undefined): ShownShape | null {
  if (geometry === undefined || geometry.kind === "rect") return { preset: "rect", adjust: {} }
  if (geometry.kind === "ellipse") return { preset: "ellipse", adjust: {} }
  if (geometry.kind !== "preset" || !isPreset(geometry.name)) return null
  return { preset: geometry.name, adjust: doom.adjustOf(geometry.name, geometry.adjust) }
}

export function shapeWrite(value: unknown): doom.Geometry | undefined {
  if (typeof value !== "object" || value === null || !("preset" in value)) return undefined
  const { preset } = value
  if (typeof preset !== "string" || !isPreset(preset)) return undefined
  const held = "adjust" in value && typeof value.adjust === "object" && value.adjust !== null ? value.adjust : {}
  const numbers = Object.entries(held).filter((entry): entry is [string, number] => typeof entry[1] === "number")
  return doom.shapeGeometry(preset, Object.fromEntries(numbers))
}
