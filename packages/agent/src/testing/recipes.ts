import type { DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { guide } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { scriptLimits } from "../budget.js"
import { callTool } from "../index.js"
import { memoryDecks } from "./memory-decks.js"

type Box = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }
export type Part = {
  readonly name: string
  readonly material: string
  readonly at: readonly number[]
  readonly rotate?: readonly number[]
  readonly seen?: boolean
  readonly shape: {
    readonly kind: string
    readonly points?: readonly (readonly number[])[]
    readonly size?: readonly number[]
    readonly height?: number
    readonly holes?: readonly unknown[]
    readonly outline?: readonly (readonly number[])[]
  }
}
type Props = {
  readonly parts: readonly Part[]
  readonly pins: readonly { readonly label: string }[]
  readonly groups?: readonly { readonly name: string; readonly apart: readonly number[] }[]
  readonly camera: { readonly eye?: readonly number[] }
  readonly studio: {
    readonly dimensions?: readonly { readonly value: number; readonly unit?: string; readonly vertex?: unknown }[]
    readonly section?: { readonly whole: readonly string[] }
    readonly room?: { readonly sun: readonly number[]; readonly sky: number }
    readonly materials: readonly { readonly name: string; readonly pattern?: unknown }[]
  }
}
export type Drawing = {
  readonly problems: unknown
  readonly props: Props
  readonly box: Box
  readonly picture: Pick<Box, "w" | "h">
  readonly words: readonly (readonly [string, Box])[]
  readonly labels: readonly string[]
  readonly shown: readonly string[]
}

const host = memoryDecks(() => doom.doomFromTree({ theme: testTheme, slides: [] }).doom)
let calls = 0
const next = () => `recipes${String((calls += 1))}`

export const scriptsOf = (page: string) =>
  [...guide(page, "deck")!.markdown.matchAll(/\n```\n([\s\S]*?)\n```/g)].map(([, script]) => script!)

export function changed(script: string, from: string, to: string): string {
  expect(script).toContain(from)
  return script.replace(from, to)
}

const plain = (words: string) => words.replace(/\\(.)/g, "$1").replace(/\u00a0/g, " ")
const marksOf = ({ studio }: Props) =>
  (studio.dimensions ?? []).map(({ value, unit, vertex }) =>
    vertex === undefined ? `${String(value)} ${String(unit)}` : `${String(value)}°`,
  )

export async function newDeck() {
  const session = { agent: "recipes", mint: next }
  const created = await callTool("airdesign_execute", { script: "createDeck()" }, session, host)
  const deck = created.fields.deck as DeckId
  const send = (script: string) => callTool("airdesign_execute", { deck, script }, { ...session, once: next() }, host)
  return { deck, send }
}

async function draw(script: string): Promise<Drawing> {
  const { deck, send } = await newDeck()
  const made = await send(script)
  expect(made.ok, JSON.stringify(made.fields).slice(0, 900)).toBe(true)
  const figure = made.fields.result as doom.NodeId
  const read = await send(`
    const figure = get({target:${JSON.stringify(figure)}});
    [figure.box, figure.nodes.filter(node => node.text).map(node => [node.text, node.box])]
  `)
  expect(read.ok, JSON.stringify(read.fields).slice(0, 900)).toBe(true)
  const [box, words] = read.fields.result as [Box, Drawing["words"]]
  const saved = host.decks.get(deck)!
  const props = doom.propOf(saved.nodes.get(figure), "origin")!.props as Props
  const model = doom.descendantsOf(saved, figure).find((node) => doom.propOf(node, "name") === "Model")!
  const { x, y } = doom.propOf(model, "plot") as unknown as Readonly<Record<"x" | "y", readonly [number, number]>>
  const [[left, right], [top, bottom]] = [x, y]
  return {
    problems: made.fields.problems,
    props,
    box,
    picture: { w: right - left, h: bottom - top },
    words,
    labels: [...props.pins.map(({ label }) => label), ...marksOf(props)].sort(),
    shown: words.map(([text]) => plain(text)).sort(),
  }
}

const drawings = new Map<string, Promise<Drawing>>()

export function drawn(script: string): Promise<Drawing> {
  const made = drawings.get(script) ?? draw(script)
  drawings.set(script, made)
  return made
}

export const partOf = ({ props }: Drawing, name: string) => props.parts.find((part) => part.name === name)!

type Recipe = {
  readonly page: string
  readonly least?: number
  readonly arrows?: readonly string[]
  readonly across?: readonly [left: string, right: string]
  readonly also?: Readonly<Record<string, (drawing: Drawing) => void>>
}

function centreOf({ words }: Drawing, start: string): number {
  const found = words.find(([text]) => text.startsWith(start))
  expect(found, `${start} in ${words.map(([text]) => text).join(" | ")}`).toBeDefined()
  const [, { x, w }] = found!
  return x + w / 2
}

export const sideOf = (drawing: Drawing, start: string) =>
  centreOf(drawing, start) < drawing.box.w / 2 ? "left" : "right"

export function testRecipes(index: string, recipes: readonly Recipe[]) {
  it(`sends a reader from the studio page to the ${index} page and on to each recipe`, () => {
    expect(guide("studio", "deck")!.markdown).toContain(`\`${index}\``)
    for (const { page } of recipes) {
      expect(guide(index, "deck")!.markdown).toContain(`\`${page}\``)
      expect(guide(page, "deck")?.listed).toBe(false)
      expect(guide(page, "deck")?.files[0]?.size).toBeLessThanOrEqual(12_000)
    }
  })

  describe.each(recipes)("the $page recipe", ({ page, least = 3, arrows, across, also = {} }) => {
    const drawing = () => drawn(scriptsOf(page)[0]!)

    it("draws every label with no problem", { timeout: scriptLimits.ms }, async () => {
      const { labels, problems, shown } = await drawing()
      expect(problems).toEqual([])
      expect(labels.length).toBeGreaterThanOrEqual(least)
      expect(shown).toEqual(labels)
    })

    if (arrows !== undefined)
      it("draws the flow its title claims", { timeout: scriptLimits.ms }, async () => {
        const { props } = await drawing()
        expect(props.parts.filter(({ shape }) => shape.kind === "arrow").map(({ name }) => name)).toEqual(arrows)
      })

    if (across !== undefined)
      it(`reads left to right from ${across[0]} to ${across[1]}`, { timeout: scriptLimits.ms }, async () => {
        const made = await drawing()
        expect(centreOf(made, across[0])).toBeLessThan(centreOf(made, across[1]))
      })

    for (const [title, check] of Object.entries(also))
      it(title, { timeout: scriptLimits.ms }, async () => check(await drawing()))
  })
}
