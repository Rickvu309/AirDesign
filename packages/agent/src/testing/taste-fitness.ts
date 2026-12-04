import { readDeckId, type DeckId } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { testTheme } from "@airdesign/doom/testing"
import { blocks, formats, pieces, problemRules, styles, type Need } from "@airdesign/taste"
import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "../index.js"
import { worded } from "../problem-words.js"
import { memoryDecks } from "./memory-decks.js"

const wide = formats.find(({ name }) => name === "wide")!.size
const standard = formats.find(({ name }) => name === "standard")!.size
const start = (size: doom.Props["size"]) => () =>
  doom.doomFromTree({ theme: testTheme, size, slides: [{ name: "Title", children: [] }] }).doom
const estimate = doom.measureWith({})

type Look = {
  readonly label: string
  readonly style: string
  readonly variant?: string
  readonly changesTextSizes: boolean
}

const looks: readonly Look[] = styles.flatMap((style) => [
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

async function drawn(look: Look, { draw }: Drawing, size: doom.Props["size"]) {
  const decks = memoryDecks(start(size))
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  const call = async (script: string, deck?: DeckId) => {
    session.once = `call${String((calls += 1))}`
    const result = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    expect(result.ok, JSON.stringify(result.fields)).toBe(true)
    return result.fields
  }

  const created = readDeckId((await call(`createDeck({ style: "${look.style}" })`)).deck)
  if (!created.ok) throw new Error("createDeck did not return a deck ID")
  const { deck } = created
  if (look.variant !== undefined) await call(lookOf(look), deck)
  const { result: slide } = await call(`insert({ kind: "slide" })`, deck)
  if (typeof slide !== "string") throw new Error("insert did not return a slide ID")
  await call(draw(slide), deck)

  const problems = (fold: doom.Doom) => {
    const slides = doom.slidesOf(fold).map((slide) => slide.id)
    return worded(fold, doom.layoutProblems(fold, slides, estimate, problemRules)).map((problem) => problem.note)
  }
  const drawnFold = decks.decks.get(deck)!
  const restyled = async (target: Look) => {
    decks.decks.set(deck, drawnFold)
    await call(lookOf(target), deck)
    return problems(decks.decks.get(deck)!)
  }
  return { problems: () => problems(drawnFold), restyled }
}

function testWide(drawings: readonly Drawing[], sourceLooks: readonly Look[]) {
  for (const look of sourceLooks)
    for (const drawing of drawings)
      describe(`${drawing.name} · ${look.label}`, { concurrent: false }, () => {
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
            const found: Record<string, readonly string[]> = {}
            for (const target of sizedLooks.filter((target) => target !== look)) {
              beforeAll(async () => {
                const problems = await placed!.restyled(target)
                if (problems.length > 0) found[target.label] = problems
              })
            }
            it(`${drawing.name} drawn in ${look.label}`, () => {
              expect(found).toEqual({})
            })
          })
      })
}

type StyleRange = { readonly after?: string; readonly through?: string }

export function testBlocks(need: Need, { after, through }: StyleRange = {}) {
  const drawings = blocks()
    .filter((block) => block.need === need)
    .map(({ name, ...listed }) => ({
      name: `block ${name}`,
      draw: (slide: string) =>
        `insert({ kind: "block", block: "${name}", parent: "${slide}", box: ${"fills" in listed ? "{ x: 0, y: 0 }" : "{ x: 120, y: 280 }"} })`,
    }))

  const sourceLooks = looks.filter(
    ({ style }) => (after === undefined || style > after) && (through === undefined || style <= through),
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
    expect(sizedLooks.length).toBeGreaterThan(styles.length)
  })

  testWide(drawings, looks)

  describe("every kit piece draws clean on a 4:3 slide in every style and variant", () => {
    for (const look of looks)
      for (const drawing of drawings)
        it(`${drawing.name} in ${look.label}`, async () => {
          expect((await drawn(look, drawing, standard)).problems()).toEqual([])
        })
  })
}
