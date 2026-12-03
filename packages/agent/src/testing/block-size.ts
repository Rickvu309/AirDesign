import * as doom from "@airdesign/doom"
import { blocks, formats, newDeckTheme, problemRules, styles, variablesOf, type Need } from "@airdesign/taste"
import { beforeAll, describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "../index.js"
import { memoryDecks } from "./memory-decks.js"

const estimate = doom.measureWith({})

export const ignoringEmptyPictures = (problems: readonly { readonly code: string }[]) =>
  problems.filter(({ code }) => code !== "missing-image")

export function agent(size: doom.Props["size"], initial?: ReadonlyMap<string, doom.Doom>) {
  const decks = memoryDecks(
    () => doom.doomFromTree({ theme: newDeckTheme, size, slides: [{ name: "Title", children: [] }] }).doom,
    initial,
  )
  const host: DeckHost = { ...decks, measure: async () => ({ measure: estimate, missing: new Map() }) }
  let minted = 0
  let calls = 0
  const session: Session = { agent: "aira", mint: () => `minted${String((minted += 1))}` }
  const execute = async (script: string, deck?: string) => {
    session.once = `call${String((calls += 1))}`
    const { ok, fields } = await callTool(
      "airdesign_execute",
      { script, ...(deck === undefined ? {} : { deck }) },
      session,
      host,
    )
    return { ok, fields: fields as Record<string, any> }
  }
  return {
    decks: decks.decks,
    readGuide: (name: string) => callTool("airdesign_read_skill", { name }, session, host),
    execute,
    made: async () => {
      const { ok, fields } = await execute("createDeck()")
      expect(ok, JSON.stringify(fields)).toBe(true)
      return fields as { deck: string; slides: string[] }
    },
  }
}

const looks = styles.flatMap(({ id, theme, variants }) => [
  { id, label: id, variant: undefined, theme },
  ...variants.map(({ name, theme }) => ({ id, label: `${id}/${name}`, variant: name, theme })),
])

export function testBlockSizes(need: Need, format: (typeof formats)[number]["name"]) {
  const { size } = formats.find(({ name }) => name === format)!
  for (const { id: style, label, variant, theme } of looks)
    describe(`${label} / ${format}`, () => {
      const listed = blocks(variablesOf(theme, size), theme)
        .filter((block) => block.need === need)
        .flatMap(({ name, fills, minimum, variantMinimums }) => [
          { name, fills, minimum, props: {}, selection: "defaults" },
          ...variantMinimums.map(({ variant, ...selected }) => ({ name, fills, ...selected, selection: variant })),
        ])
      const setup = agent(size)
      let placedIn: { deck: string; slides: string[] }
      beforeAll(async () => {
        const created = await setup.execute(`createDeck(${JSON.stringify({ format, style })})`)
        expect(created.ok, JSON.stringify(created.fields)).toBe(true)
        placedIn = created.fields as typeof placedIn
        if (variant !== undefined) {
          const chosen = await setup.execute(`variables(${JSON.stringify({ style, variant })})`, placedIn.deck)
          expect(chosen.ok, JSON.stringify(chosen.fields)).toBe(true)
        }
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
          const { box: { w, h }, problems } = get({ target: own })
          const growth = { w: w * 1.5, h: h * 1.5 }
          const large = { ...at, w: Math.min(growth.w, room.w), h: Math.min(growth.h, room.h) }
          const place = (box) => insert({ kind: "block", block: "${block}", parent: insert({ kind: "slide" }), box, ...props })
          ;({ room, problems, growth, large, ids: [place({ ...at, ...${JSON.stringify(minimum)} }), own, place(large)] })
        `,
            deck,
          )
          expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
          const { room, problems, growth, large, ids } = answer.fields.result
          const [fold] = by.decks.values()
          expect(fold).toBeDefined()
          expect(ids).toHaveLength(3)
          for (const [index, id] of ids.entries()) {
            const node = doom.nodeId(id)
            const slide = doom.slideOf(fold!, node)
            expect(slide).toBeDefined()
            const drawn = doom.resolveSlide(fold!, slide!, estimate)
            const { w, h } = drawn.find((layer) => layer.id === node)!.box
            const at = `${["minimum", "default", "1.5x"][index]} at ${String(w)} × ${String(h)} px`
            if (index === 2 && (growth.w !== large.w || growth.h !== large.h))
              await annotate(`${at} (capped by slide room)`)
            expect(h, at).toBeLessThanOrEqual(room.h)
            expect(w, at).toBeLessThanOrEqual(room.w)
            expect(doom.slideLayoutProblems(fold!, slide!, drawn, estimate, problemRules), at).toEqual([])
          }
          expect(
            ignoringEmptyPictures([...problems, ...(answer.fields.problems ?? [])]),
            `${block} in ${label} / ${format}`,
          ).toEqual([])
        },
      )
    })
}
