import { readDeckId, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { blocks, fitMeasure, formats, pieces, problemRules, type Need } from "@airdesign/taste"
import { sweptStyles } from "@airdesign/taste/testing"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "../index.js"
import { worded } from "../problem-words.js"
import { memoryDecks } from "./memory-decks.js"

const wide = formats.find(({ name }) => name === "wide")!.size
const standard = formats.find(({ name }) => name === "standard")!.size
const start = (size: doom.Props["size"]) => () =>
  doom.doomFromTree({ theme: testTheme, size, slides: [{ name: "Title", children: [] }] }).doom
const fit = fitMeasure

type Look = {
  readonly label: string
  readonly style: string
  readonly variant?: string
  readonly changesTextSizes: boolean
}

const looks: readonly Look[] = sweptStyles.flatMap((style) => [
  { label: style.id, style: style.id, changesTextSizes: true },
  ...style.variants.map(({ name, theme }) => ({
    label: `${style.id} ${name}`,
    style: style.id,
    variant: name,
    changesTextSizes: JSON.stringify(theme.textStyles) !== JSON.stringify(style.theme.textStyles),
  })),
])

const sizedLooks = looks.filter(({ changesTextSizes }) => changesTextSizes)

const lookOf = ({ style, variant }: Look) => `variables(${JSON.stringify({ style, variant })})`

type Drawing = { readonly name: string; readonly draw: (slide: string) => string }

let hosts = 0

function hostFor(decks: ReturnType<typeof memoryDecks>): DeckHost {
  hosts += 1
  return { ...decks, account: `fit${String(hosts)}`, measure: async () => ({ measure: fit, missing: new Map() }) }
}

async function execute(host: DeckHost, script: string, deck?: DeckId) {
  let minted = 0
  const session: Session = {
    agent: "aira",
    mint: () => `minted${String((minted += 1))}`,
    once: `call${String((hosts += 1))}`,
  }
  const result = await callTool("airdesign_execute", { script, ...(deck === undefined ? {} : { deck }) }, session, host)
  expect(result.ok, JSON.stringify(result.fields)).toBe(true)
  return result.fields
}

const problemNotes = (fold: doom.Doom) => {
  const slides = doom.slidesOf(fold).map((slide) => slide.id)
  return worded(fold, doom.layoutProblems(fold, slides, fit, problemRules)).map((problem) => problem.note)
}

type Base = { readonly deck: DeckId; readonly slide: string; readonly fold: doom.Doom }

const bases = new Map<string, Promise<Base>>()

function baseFor(look: Look, size: doom.Props["size"]) {
  const key = `${look.label}:${String(size.w)}x${String(size.h)}`
  const known = bases.get(key)
  if (known !== undefined) return known
  const made = (async () => {
    const decks = memoryDecks(start(size))
    const host = hostFor(decks)
    const created = readDeckId((await execute(host, `createDeck({ style: "${look.style}" })`)).deck)
    if (!created.ok) throw new Error("createDeck did not return a deck ID")
    const { deck } = created
    const { result: slide } = await execute(
      host,
      `${look.variant === undefined ? "" : `${lookOf(look)}\n`}insert({ kind: "slide" })`,
      deck,
    )
    if (typeof slide !== "string") throw new Error("insert did not return a slide ID")
    const fold = decks.decks.get(deck)
    if (fold === undefined) throw new Error("createDeck did not keep the deck")
    return { deck, slide, fold }
  })()
  bases.set(key, made)
  return made
}

async function pooled<T>(items: readonly T[], run: (item: T) => Promise<void>) {
  if (items.length === 0) return
  let next = 0
  await Promise.all(
    Array.from({ length: Math.min(4, items.length) }, async () => {
      while (next < items.length) {
        const item = items[next]
        next += 1
        if (item !== undefined) await run(item)
      }
    }),
  )
}

async function drawn(look: Look, { draw }: Drawing, size: doom.Props["size"]) {
  const base = await baseFor(look, size)
  const decks = memoryDecks(start(size), new Map([[base.deck, base.fold]]))
  await execute(hostFor(decks), draw(base.slide), base.deck)
  const drawnFold = decks.decks.get(base.deck)!
  const restyled = async (targets: readonly Look[]) => {
    const found: Record<string, readonly string[]> = {}
    await pooled(targets, async (target) => {
      const copy = memoryDecks(start(size), new Map([[base.deck, drawnFold]]))
      await execute(hostFor(copy), lookOf(target), base.deck)
      const notes = problemNotes(copy.decks.get(base.deck)!)
      if (notes.length > 0) found[target.label] = notes
    })
    return found
  }
  return { problems: () => problemNotes(drawnFold), restyled }
}

function testWide(drawings: readonly Drawing[], sourceLooks: readonly Look[]) {
  for (const look of sourceLooks)
    for (const drawing of drawings)
      describe(`${drawing.name}, ${look.label}`, { concurrent: false }, () => {
        let placed: Awaited<ReturnType<typeof drawn>> | undefined
        beforeAll(async () => {
          placed = await drawn(look, drawing, wide)
        })
        afterAll(() => {
          placed = undefined
        })

        it(`${drawing.name} in ${look.label}`, () => {
          expect(placed!.problems()).toEqual([])
        })

        if (look.changesTextSizes)
          describe("after switching styles", () => {
            let found: Record<string, readonly string[]> = {}
            beforeAll(async () => {
              found = await placed!.restyled(sizedLooks.filter((target) => target !== look))
            })
            it(`${drawing.name} drawn in ${look.label}`, () => {
              expect(found).toEqual({})
            })
          })
      })
}

type StyleRange = {
  readonly after?: string
  readonly through?: string
  readonly file?: number
  readonly total?: number
}

function shard<T>(items: readonly T[], file: number, total: number): readonly T[] {
  if (total <= 1) return items
  return items.filter((_, index) => index % total === file - 1)
}

export function testBlocks(need: Need, { after, through, file = 1, total = 1 }: StyleRange = {}) {
  const drawings = shard(
    blocks()
      .filter((block) => block.need === need)
      .map(({ name, ...listed }) => ({
        name: `block ${name}`,
        draw: (slide: string) =>
          `insert({ kind: "block", block: "${name}", parent: "${slide}", box: ${"fills" in listed ? "{ x: 0, y: 0 }" : "{ x: 120, y: 280 }"} })`,
      })),
    file,
    total,
  )
  if (drawings.length === 0)
    throw new Error(`no ${need} blocks in taste-fitness file ${String(file)} of ${String(total)}`)

  const sourceLooks = looks.filter(
    ({ style }) => (after === undefined || style > after) && (through === undefined || style <= through),
  )
  if (sourceLooks.length === 0)
    it.skip(
      `${need} blocks in these styles run only in the full sweep: pnpm test:all-styles packages/agent/src/taste-fitness/${need}`,
    )
  testWide(drawings, sourceLooks)
}

export function testKitPieces() {
  const drawings = pieces().map(({ name }) => ({
    name: `kit/${name}`,
    draw: (slide: string) => `copy({ from: "kit/${name}", parent: "${slide}", box: { x: 120, y: 120 } })`,
  }))

  it("finds pieces and blocks to judge", () => {
    expect(drawings.length).toBeGreaterThan(0)
    expect(blocks().length).toBeGreaterThan(0)
  })

  it("switches between looks whose text sizes differ", () => {
    expect(sizedLooks.length).toBeGreaterThan(sweptStyles.length)
  })

  testWide(drawings, looks)

  describe("every kit piece draws clean on a 4:3 slide in every style and variant", () => {
    const placed = new Map<string, readonly string[]>()
    beforeAll(async () => {
      const jobs = looks.flatMap((look) => drawings.map((drawing) => ({ look, drawing })))
      await pooled(jobs, async ({ look, drawing }) => {
        placed.set(`${drawing.name}|${look.label}`, (await drawn(look, drawing, standard)).problems())
      })
    })
    for (const look of looks)
      for (const drawing of drawings)
        it(`${drawing.name} in ${look.label}`, () => {
          expect(placed.get(`${drawing.name}|${look.label}`)).toEqual([])
        })
  })
}
