import * as doom from "@airdesign/doom"
import { starts } from "@airdesign/doom/testing"
import { blocks, fitMeasure, formats, type Need, newDeckTheme, variablesOf } from "@airdesign/taste"
import { sweptStyles } from "@airdesign/taste/testing"
import { beforeAll, describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "../index.js"
import { memoryDecks } from "./memory-decks.js"

const fit = fitMeasure

export const ignoringEmptyPictures = (problems: readonly { readonly code: string }[]) =>
  problems.filter(({ code }) => code !== "missing-image")

export function agent(size: doom.Props["size"], initial?: ReadonlyMap<string, doom.Doom>) {
  const decks = memoryDecks(
    () => doom.doomFromTree({ theme: newDeckTheme, size, slides: [{ name: "Title", children: [] }] }).doom,
    initial,
  )
  const host: DeckHost = { ...decks, measure: async () => ({ measure: fit, missing: new Map() }) }
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  const execute = async (script: string, deck?: string, runId?: string) => {
    session.once = `call${String((calls += 1))}`
    const { ok, fields } = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }), ...(runId === undefined ? {} : { runId }) },
      session,
      host,
    )
    return { ok, fields: fields as Record<string, any> }
  }
  return {
    decks: decks.decks,
    readGuide: (name: string) => callTool("airdesign_read_skill", { name }, session, host),
    undoRun: async (deck: string, runId: string) => {
      session.once = `call${String((calls += 1))}`
      return callTool("airdesign_undo_run", { deck, runId }, session, host)
    },
    execute,
    made: async () => {
      const { ok, fields } = await execute("createDeck()")
      expect(ok, JSON.stringify(fields)).toBe(true)
      return fields as { deck: string; slides: string[] }
    },
  }
}

export function storeTheme(decks: Map<unknown, doom.Doom>, deck: string, theme: doom.Theme, once: string) {
  const fold = decks.get(deck)!
  if (doom.sameValue(doom.deckOf(fold).theme, theme)) return
  const landing = doom.land(fold, [{ node: doom.deckNode(fold)!.id, prop: "theme", value: theme }], {
    author: { kind: "person", id: "person" },
    once: `theme-${once}`,
    measure: fit,
    starts,
  })
  if (doom.isRefusal(landing)) throw new Error(JSON.stringify(landing))
  decks.set(deck, landing.after)
}

const looks = sweptStyles.flatMap(({ id, theme, variants }) => [
  { id, label: id, variant: undefined, theme },
  ...variants.map(({ name, theme }) => ({ id, label: `${id}/${name}`, variant: name, theme })),
])

function shard<T>(items: readonly T[], file: number, total: number): readonly T[] {
  if (total <= 1) return items
  return items.filter((_, index) => index % total === file - 1)
}

export function testBlockSizes(need: Need, format: (typeof formats)[number]["name"], file = 1, total = 1) {
  const { size } = formats.find(({ name }) => name === format)!
  const chosen = new Set(
    shard(
      blocks()
        .filter((block) => block.need === need)
        .map((block) => block.name),
      file,
      total,
    ),
  )
  if (chosen.size === 0) throw new Error(`no ${need} blocks in block-size file ${String(file)} of ${String(total)}`)
  for (const { id: style, label, variant, theme } of looks)
    describe(`${label} / ${format}`, () => {
      const listed = blocks(variablesOf(theme, size), theme)
        .filter((block) => chosen.has(block.name))
        .flatMap(({ name, fills, minimum, variantMinimums }) => [
          { name, fills, minimum, props: {}, selection: "defaults" },
          ...variantMinimums.map(({ variant, ...selected }) => ({ name, fills, ...selected, selection: variant })),
        ])
      const setup = agent(size)
      let placedIn: { deck: string; slides: string[] }
      beforeAll(async () => {
        const created = await setup.execute(`createDeck(${JSON.stringify({ format })})`)
        expect(created.ok, JSON.stringify(created.fields)).toBe(true)
        placedIn = created.fields as typeof placedIn
        storeTheme(setup.decks as Map<unknown, doom.Doom>, placedIn.deck, theme, `${style}/${variant ?? ""}`)
      })

      it.for(listed)(
        "draws $name ($selection) without problems inside its room at its minimum, default and one-and-a-half size",
        async ({ name: block, minimum, fills, props }, { annotate }) => {
          const by = agent(size, setup.decks)
          const { deck, slides } = placedIn
          const whole = fills === "slide"
          const answer = await by.execute(
            `
          const v = variables({})
          const at = ${whole} ? { x: 0, y: 0 } : { x: v["layout.margin.side"], y: 0 }
          const room = ${whole}
            ? { w: v["layout.slide.w"], h: v["layout.slide.h"] }
            : { w: v["layout.region.body.w"], h: v["layout.region.body.h"] }
          const props = ${JSON.stringify(props)}
          const own = insert({ kind: "block", block: "${block}", parent: "${slides[0]}", box: at, ...props })
          const { box: { w, h } } = get({ target: own })
          const growth = { w: w * 1.5, h: h * 1.5 }
          const large = { ...at, w: Math.min(growth.w, room.w), h: Math.min(growth.h, room.h) }
          const place = (box) => insert({ kind: "block", block: "${block}", parent: insert({ kind: "slide" }), box, ...props })
          ;({ room, growth, large, ids: [place({ ...at, ...${JSON.stringify(minimum)} }), own, place(large)] })
        `,
            deck,
          )
          expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
          const { room, growth, large, ids } = answer.fields.result
          const [fold] = by.decks.values()
          expect(fold).toBeDefined()
          expect(ids).toHaveLength(3)
          for (const [index, id] of ids.entries()) {
            const node = doom.nodeId(id)
            const slide = doom.slideOf(fold!, node)
            expect(slide).toBeDefined()
            const { w, h } = doom.solveLayout(fold!, slide!, fit).get(node)!
            const at = `${["minimum", "default", "1.5x"][index]} at ${String(w)} × ${String(h)} px`
            if (index === 2 && (growth.w !== large.w || growth.h !== large.h))
              await annotate(`${at} (capped by slide room)`)
            expect(h, at).toBeLessThanOrEqual(room.h)
            expect(w, at).toBeLessThanOrEqual(room.w)
          }
          expect(ignoringEmptyPictures(answer.fields.problems ?? []), `${block} in ${label} / ${format}`).toEqual([])
          expect(answer.fields.note).toContain("Layout clear:")
        },
      )
    })
}
