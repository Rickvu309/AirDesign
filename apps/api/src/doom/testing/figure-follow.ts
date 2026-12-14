import type { Said } from "./findings-corpus.js"

export type Figure = {
  parts: { name: string; on?: string; at?: number[]; length?: number; move?: string; material?: string }[]
  camera?: unknown
  studio?: Record<string, unknown>
}

export const figureOf = (script: string): Figure =>
  JSON.parse(
    (script.match(/block\(s, "figure", (\{.*\}), \{ w: [^}]*\}\)/) ??
      script.match(/block\(s, "figure", (\{.*\})\)/))![1]!,
  ) as Figure

function moved(said: Said, script: string) {
  const found = said.note.match(/Move "(.+?)" (?:along ([+-])([xyz])|(up|down)) by ([\d.]+)/)
  if (found === null) return undefined
  const [, name, sign, axis, way, by] = found
  const at = axis === undefined ? 2 : "xyz".indexOf(axis)
  const step = (sign === "-" || way === "down" ? -1 : 1) * Number(by)
  const figure = figureOf(script)
  const carried = new Set([name, ...[...said.note.matchAll(/the detail "(.+?)"/g)].map(([, each]) => each)])
  for (const part of figure.parts)
    if (carried.has(part.name) && part.at !== undefined) part.at[at] = Number((part.at[at]! + step).toFixed(3))
  return figure
}

export const figureMove = (said: Said, script: string) => {
  const figure = moved(said, script)
  return figure && `update({ target: "${said.node!}", props: { parts: ${JSON.stringify(figure.parts)} } })`
}

export const pokeMove = (said: Said, script: string) => {
  const figure = moved(said, script)
  if (figure === undefined) return undefined
  const host = said.note.match(/give "(.+?)" a glass material/)?.[1]
  for (const part of figure.parts) if (part.name === host) part.material = "Clear"
  const materials = [
    ...(figure.studio?.materials as unknown[]),
    ...(host === undefined ? [] : [{ name: "Clear", finish: "glass" }]),
  ]
  return `update({ target: "${said.node!}", props: { parts: ${JSON.stringify(figure.parts)}, studio: ${JSON.stringify({ ...figure.studio, materials })} } })`
}
