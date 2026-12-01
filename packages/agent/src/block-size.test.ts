import * as doom from "@airdesign/doom"
import { blocks, formats, newDeckTheme, styles } from "@airdesign/taste"
import { beforeAll, describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { memoryDecks } from "./testing/memory-decks.js"

const estimate = doom.measureWith({})

const ignoringEmptyPictures = (problems: readonly { readonly code: string }[]) =>
  problems.filter(({ code }) => code !== "missing-image")

function agent(size: doom.Props["size"]) {
  const decks = memoryDecks(
    () => doom.doomFromTree({ theme: newDeckTheme, size, slides: [{ name: "Title", children: [] }] }).doom,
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
    execute,
    made: async () => {
      const { ok, fields } = await execute("createDeck()")
      expect(ok, JSON.stringify(fields)).toBe(true)
      return fields as { deck: string; slides: string[] }
    },
  }
}

describe("a block's size", () => {
  for (const { name: format, size } of formats)
    for (const { id: style } of styles)
      describe(`${style} / ${format}`, () => {
        const by = agent(size)
        it.each([...blocks()])(
          "draws $name without problems inside its room at its minimum, default and one-and-a-half size",
          async ({ name: block, minimum, ...listed }) => {
            const created = await by.execute(`createDeck(${JSON.stringify({ format, style })})`)
            expect(created.ok, JSON.stringify(created.fields)).toBe(true)
            const { deck, slides } = created.fields as { deck: string; slides: string[] }
            const whole = "fills" in listed
            const answer = await by.execute(
              `
              const v = variables({})
              const at = ${whole} ? { x: 0, y: 0 } : { x: v["layout.margin.side"], y: 0 }
              const room = ${whole}
                ? { w: v["layout.slide.w"], h: v["layout.slide.h"] }
                : { w: v["layout.region.body.w"], h: v["layout.region.body.h"] }
              const own = insert({ kind: "block", block: "${block}", parent: "${slides[0]}", box: at })
              const { w, h } = get({ target: own }).box
              const large = { ...at, w: Math.min(w * 1.5, room.w), h: Math.min(h * 1.5, room.h) }
              remove({ target: own })
              ;[{ ...at, ...${JSON.stringify(minimum)} }, { ...at, w, h }, large].map((box) => {
                const placed = insert({ kind: "block", block: "${block}", parent: insert({ kind: "slide" }), box })
                const { problems, box: drawn } = get({ target: placed })
                return { problems, pastTheBody: Math.max(0, Math.ceil(drawn.h - room.h)) }
              })
            `,
              deck,
            )
            expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
            const fits = { problems: [], pastTheBody: 0 }
            const drawn = answer.fields.result.map((size: { problems: { code: string }[]; pastTheBody: number }) => ({
              ...size,
              problems: ignoringEmptyPictures(size.problems),
            }))
            expect(drawn, `${block} in ${style}`).toEqual([fits, fits, fits])
            expect(ignoringEmptyPictures(answer.fields.problems ?? []), `${block} in ${style}`).toEqual([])
          },
        )
      })

  it("refuses content that runs past the slide's body in the box it is placed in, on insert and on update, naming the room and the fix", async () => {
    const by = agent(formats[0]!.size)
    const { deck, slides } = await by.made()
    const { minimum } = blocks().find(({ name }) => name === "statement")!
    const long = "We need $14M to open 40 stores in Benelux by the end of Q3 2027, ".repeat(2)
    const box = { x: 120, y: 120, w: minimum.w }
    const refusal = {
      field: "box",
      note: expect.stringMatching(
        new RegExp(
          `statement: at ${String(minimum.w)} px wide this needs \\d+ px of height and a slide's body holds 680 px\\. Use shorter text, or a box at least \\d+ px wide\\.`,
        ),
      ),
    }
    const inserted = await by.execute(
      `insert({ kind: "block", block: "statement", parent: "${slides[0]}", box: ${JSON.stringify(box)}, statement: ${JSON.stringify(long)} })`,
      deck,
    )
    expect(inserted.fields).toMatchObject({ verb: "insert", ...refusal })
    const placed = await by.execute(
      `insert({ kind: "block", block: "statement", parent: "${slides[0]}", box: ${JSON.stringify(box)} })`,
      deck,
    )
    const updated = await by.execute(
      `update({ target: "${placed.fields.result}", props: { statement: ${JSON.stringify(long)} } })`,
      deck,
    )
    expect(updated.fields).toMatchObject({ verb: "update", ...refusal })
  })

  it("refuses to place or resize a block below the minimum of its layout, naming it and the narrower layout", async () => {
    const by = agent(formats[0]!.size)
    const { deck, slides } = await by.made()
    const { minimum, forms } = blocks().find(({ name }) => name === "driver-equation")!
    const regular = forms[0]!.minimum.w
    const place = (box: object) =>
      by.execute(
        `insert({ kind: "block", block: "driver-equation", parent: "${slides[0]}", box: ${JSON.stringify(box)} })`,
        deck,
      )
    const refusal = (least: number) => ({
      field: "box.w",
      note: expect.stringContaining(`at least ${String(least)} px wide`),
    })
    expect((await place({ x: 120, y: 120, w: minimum.w - 1 })).fields).toMatchObject(refusal(minimum.w))
    const placed = await place({ x: 120, y: 120 })
    const resize = (w: number) =>
      by.execute(`update({ target: "${placed.fields.result}", box: { w: ${String(w)} } })`, deck)
    const shrunk = await resize(regular - 1)
    expect(shrunk.fields).toMatchObject(refusal(regular))
    expect(shrunk.fields.note).toContain(`down to ${String(minimum.w)} px wide`)
    expect((await resize(regular)).ok).toBe(true)
    expect((await place({ x: 120, y: 600, w: minimum.w })).ok).toBe(true)
  })
})

describe("a block without a box", () => {
  const by = agent(formats[0]!.size)
  let created: { deck: string; slides: string[] }
  beforeAll(async () => {
    created = await by.made()
  })
  const titled = (slide: string) => `
    const v = variables({})
    const title = insert({ kind: "text", parent: "${slide}", text: "A title", textStyle: "title" })
    const body = { x: v["layout.margin.side"], w: v["layout.region.body.w"], bottom: v["layout.region.body.y"] + v["layout.region.body.h"] }
    const under = get({ target: title }).box
    body.y = under.y + under.h
  `

  it.each(blocks().filter((listed) => !("fills" in listed)))(
    "places $name in the slide's free body area at its default size",
    async ({ name: block }) => {
      const { deck, slides } = created
      const answer = await by.execute(
        `
      ${titled(slides[0]!)}
      const sized = insert({ kind: "block", block: "${block}", parent: "${slides[0]}", box: { x: body.x, y: body.y } })
      const { w, h } = get({ target: sized }).box
      remove({ target: sized })
      const placed = insert({ kind: "block", block: "${block}", parent: "${slides[0]}" })
      const { box, problems } = get({ target: placed })
      remove({ target: placed })
      remove({ target: title })
      ;({ body, size: { w, h }, box, problems })
    `,
        deck,
      )
      expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
      const { body, size, box, problems } = answer.fields.result
      expect(ignoringEmptyPictures(problems)).toEqual([])
      expect({ w: box.w, h: box.h }).toEqual(size)
      expect(box.x).toBeGreaterThanOrEqual(body.x)
      expect(box.y).toBeGreaterThan(body.y)
      expect(box.x + box.w).toBeLessThanOrEqual(body.x + body.w)
      expect(box.y + box.h).toBeLessThanOrEqual(body.bottom)
    },
  )

  it.each(blocks().filter((listed) => "fills" in listed))(
    "places $name over the whole of an empty slide, and refuses it beside other layers",
    async ({ name: block }) => {
      const { deck } = await by.made()
      const answer = await by.execute(
        `
        const v = variables({})
        const empty = insert({ kind: "slide" })
        const placed = insert({ kind: "block", block: "${block}", parent: empty })
        const { box, problems } = get({ target: placed })
        ;({ box, problems, slide: { w: v["layout.slide.w"], h: v["layout.slide.h"] }, other: insert({ kind: "slide" }) })
      `,
        deck,
      )
      expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
      const { box, problems, slide, other } = answer.fields.result
      expect(ignoringEmptyPictures(problems)).toEqual([])
      expect(box).toEqual({ x: 0, y: 0, ...slide })
      const crowded = await by.execute(
        `${titled(other)}
        insert({ kind: "block", block: "${block}", parent: "${other}" })`,
        deck,
      )
      expect(crowded.ok).toBe(false)
      expect(crowded.fields).toMatchObject({ field: "box", note: expect.stringContaining("fills the whole slide") })
    },
  )

  it("keeps a block that grows with its words inside a short free area, or refuses it with the height it needs", async () => {
    const under = async (block: string, h: number) => {
      const { deck, slides } = await by.made()
      return by.execute(
        `
        ${titled(slides[0]!)}
        const floor = v["layout.region.body.y"] + ${String(h)}
        insert({ kind: "shape", parent: "${slides[0]}", box: { x: body.x, y: floor, w: body.w, h: body.bottom - floor } })
        const placed = insert({ kind: "block", block: "${block}", parent: "${slides[0]}" })
        ;({ floor, box: get({ target: placed }).box })
      `,
        deck,
      )
    }
    const short = await under("kpi", 480)
    expect(short.ok, JSON.stringify(short.fields)).toBe(true)
    expect(short.fields.result.box.y + short.fields.result.box.h).toBeLessThanOrEqual(short.fields.result.floor)
    const tall = await under("next-steps", 240)
    expect(tall.ok, JSON.stringify(tall.fields)).toBe(false)
    expect(tall.fields).toMatchObject({
      field: "box",
      note: expect.stringMatching(/needs \d+ px of height and the free area holds \d+ px/),
    })
  })

  it("shrinks toward its minimum when the free area is smaller, and refuses with the room it needs when even that does not fit", async () => {
    const { minimum } = blocks().find(({ name }) => name === "timeline")!
    const fill = async (w: number) => {
      const { deck, slides } = await by.made()
      return by.execute(
        `
        ${titled(slides[0]!)}
        const wall = body.x + body.w - ${String(w)}
        insert({ kind: "shape", parent: "${slides[0]}", box: { x: wall, y: body.y, w: ${String(w)}, h: body.bottom - body.y } })
        const placed = insert({ kind: "block", block: "timeline", parent: "${slides[0]}" })
        ;({ wall, box: get({ target: placed }).box })
      `,
        deck,
      )
    }
    const squeezed = await fill(300)
    expect(squeezed.ok, JSON.stringify(squeezed.fields)).toBe(true)
    const { wall, box } = squeezed.fields.result
    expect(box.x + box.w).toBeLessThan(wall)
    expect(box.w).toBeGreaterThanOrEqual(minimum.w)
    const crowded = await fill(800)
    expect(crowded.ok).toBe(false)
    expect(crowded.fields).toMatchObject({
      field: "box",
      note: expect.stringContaining(`at least ${String(minimum.w)} px wide`),
    })
  })
})

describe("two blocks without a box on one slide", () => {
  const pairs = [
    ["share-box", "issue-tree"],
    ["contact", "picture-grid"],
    ["driver-equation", "statement"],
    ["how-it-works", "agenda"],
    ["composition-bar", "list"],
    ["process-flow", "recommendation"],
    ["flowchart", "the-ask"],
    ["stat-strip", "message-with-support"],
    ["comparison", "timeline"],
    ["milestones", "plan-table"],
    ["customer-quote", "phases"],
    ["two-by-two", "bar"],
    ["cycle", "kpi"],
  ] as const
  const fits = { clear: true, problems: [] }
  const tooTall = { refused: expect.stringMatching(/the free area holds \d+ px|this slide has \d+ by \d+ px/) }

  for (const { name: format, size } of formats)
    for (const { id: style } of styles)
      it(`places the second below or beside the first as it is drawn, in ${style} / ${format}`, async () => {
        const by = agent(size)
        const created = await by.execute(`createDeck(${JSON.stringify({ format, style })})`)
        expect(created.ok, JSON.stringify(created.fields)).toBe(true)
        for (const [first, second] of pairs) {
          const answer = await by.execute(
            `
            const slide = insert({ kind: "slide" })
            const first = insert({ kind: "block", block: "${first}", parent: slide })
            const second = insert({ kind: "block", block: "${second}", parent: slide })
            const drawn = (target) => {
              const { box, problems } = get({ target })
              return { box, problems: problems ?? [] }
            }
            ;({ first: drawn(first), second: drawn(second), gap: variables({})["gap.group"] })
          `,
            created.fields.deck,
          )
          const placed = answer.ok
            ? ((): object => {
                const { first: one, second: two, gap } = answer.fields.result
                const below = two.box.y >= one.box.y + one.box.h + gap
                const beside = two.box.x >= one.box.x + one.box.w + gap
                return { clear: below || beside, problems: ignoringEmptyPictures([...one.problems, ...two.problems]) }
              })()
            : { refused: answer.fields.note }
          expect(placed, `${first} then ${second}`).toEqual(
            "refused" in placed && format === "standard" ? tooTall : fits,
          )
        }
      })
})
