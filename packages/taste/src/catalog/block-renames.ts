import shipped from "../../files/blocks/names.json" with { type: "json" }
import unlisted from "../../files/blocks/unlisted.json" with { type: "json" }

const shippedNames: Readonly<Record<string, string | null>> = shipped

export const nameNow = (name: string) => (Object.hasOwn(shippedNames, name) ? shippedNames[name]! : name)

export const isRetired = (name: string) => nameNow(name) === null

export const drawnNames: readonly string[] = unlisted
export const drawGuide = "diagram"

const unlistedNames = new Set(drawnNames)

export const isOffered = (name: string) => !unlistedNames.has(name)

export const drawIt = `Draw it from layers: read airdesign_read_skill({ name: "${drawGuide}" }).`
