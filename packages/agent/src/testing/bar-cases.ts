import * as doom from "@airdesign/doom"
import { styles } from "@airdesign/taste"
import { expect } from "vitest"

import { callTool, type DeckHost, type Session } from "../index.js"
import { memoryDecks } from "./memory-decks.js"

const theme = styles.find((style) => style.id === "consulting")!.theme
const blank = () => doom.doomFromTree({ theme, slides: [{ children: [] }] }).doom

function agent() {
  const decks = memoryDecks(blank)
  const host: DeckHost = { ...decks, measure: async () => ({ measure: doom.measureWith({}), missing: new Map() }) }
  let calls = 0
  const session: Session = { agent: "bars", mint: () => `m${String(calls)}` }
  return async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const { fields } = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return fields as Record<string, unknown>
  }
}

export type Finding = { readonly code: string; readonly note: string }

export const T = (
  parent: string,
  name: string,
  words: string,
  x: number,
  y: number,
  w: number,
  h: number,
  extra = "",
) =>
  `insert({ parent: ${parent}, kind: "text", name: "${name}", text: "${words}", box: { x: ${x}, y: ${y}, w: ${w}, h: ${h} }${extra} })`
export const R = (
  parent: string,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fill = `"accent1"`,
  extra = "",
) =>
  `insert({ parent: ${parent}, kind: "shape", shape: "rect", name: "${name}", fill: ${fill}, box: { x: ${x}, y: ${y}, w: ${w}, h: ${h} }${extra} })`
export const F = (name: string, parent: string, x: number, y: number, w: number, h: number, extra = "") =>
  `const ${name.replaceAll(" ", "")} = insert({ parent: ${parent}, kind: "frame", name: "${name}", box: { x: ${x}, y: ${y}, w: ${w}, h: ${h} }${extra} })`
export const L = (
  parent: string,
  name: string,
  from: readonly number[],
  to: readonly number[],
  weight: number,
  ink = "accent1",
) =>
  `insert({ parent: ${parent}, kind: "line", name: "${name}", from: { x: ${from[0]}, y: ${from[1]} }, to: { x: ${to[0]}, y: ${to[1]} }, stroke: "${ink}", strokeWidth: ${weight} })`
export const E = (parent: string, name: string, x: number, y: number, size: number) =>
  `insert({ parent: ${parent}, kind: "shape", shape: "ellipse", name: "${name}", fill: "accent1", box: { x: ${x}, y: ${y}, w: ${size}, h: ${size} } })`

export const two = "First line of the point that wraps\\nSecond line of the same point"
export const title = (y = 80) =>
  T("s", "Title", "Revenue grew 12% on two markets", 160, y, 1600, 90, `, textStyle: "title"`)
export const filled = `, fill: "background2"`
export const gradient = `{ gradient: ["accent1", "accent2"], angle: 0 }`

export async function barsOn(lines: readonly string[]) {
  const run = agent()
  const { deck, slides } = (await run("createDeck()")) as { deck: string; slides: readonly string[] }
  const edit = await run([`const s = "${String(slides[0])}"`, ...lines].join("\n"), deck)
  expect(edit.ok, JSON.stringify(edit)).not.toBe(false)
  const found = (await run("findings()", deck)).result as { advisories?: readonly Finding[] }
  return (found.advisories ?? []).filter(({ code }) => code === "accent-bar")
}
