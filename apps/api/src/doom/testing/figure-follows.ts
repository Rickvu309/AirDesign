import type { Said } from "./findings-corpus.js"

export type Figure = {
  parts: {
    name: string
    on?: string
    at?: number[]
    length?: number
    move?: string
    shape?: unknown
    rotate?: unknown
  }[]
  camera?: unknown
  studio?: Record<string, unknown>
}

export const figureOf = (script: string): Figure =>
  JSON.parse(
    (script.match(/block\(s, "figure", (\{.*\}), \{ w: [^}]*\}\)/) ??
      script.match(/block\(s, "figure", (\{.*\})\)/))![1]!,
  ) as Figure

export const figureMove = (said: Said, script: string) => {
  const found = said.note.match(/Move "(.+?)" (?:along ([+-])([xyz])|(up|down)) by ([\d.]+)/)
  if (found === null) return undefined
  const [, name, sign, axis, way, by] = found
  const at = axis === undefined ? 2 : "xyz".indexOf(axis)
  const step = (sign === "-" || way === "down" ? -1 : 1) * Number(by)
  const figure = figureOf(script)
  const carried = new Set([name, ...[...said.note.matchAll(/the detail "(.+?)"/g)].map(([, each]) => each)])
  for (const part of figure.parts)
    if (carried.has(part.name) && part.at !== undefined) part.at[at] = Number((part.at[at]! + step).toFixed(3))
  return `update({ target: "${said.node!}", props: { parts: ${JSON.stringify(figure.parts)} } })`
}

export const figureShape = (said: Said, script: string) => {
  const found = said.note.match(
    /outline of "(.+?)" in .+?set its shape to (\{.+?\})(?: with rotate:(\[[^\]]+\]))?, then/,
  )
  if (found === null) return undefined
  const [, name, shape, rotate] = found
  const figure = figureOf(script)
  for (const part of figure.parts)
    if (part.name === name) {
      part.shape = JSON.parse(shape!.replace(/(\w+):/g, '"$1":'))
      if (rotate !== undefined) part.rotate = JSON.parse(rotate)
    }
  return `update({ target: "${said.node!}", props: { parts: ${JSON.stringify(figure.parts)} } })`
}
