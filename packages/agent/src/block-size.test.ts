import { blocks, formats, newDeckTheme, offeredStyles, variablesOf } from "@airdesign/taste"
import { beforeAll, describe, expect, it } from "vitest"

import { agent, ignoringEmptyPictures } from "./testing/block-size.js"

describe("a block's size", () => {
  it.each(["journey-map", "empathy-map"])(
    "keeps a custom %s inside the slide on a switch to standard",
    async (name) => {
      const by = agent(formats[0]!.size)
      const { deck, slides } = await by.made()
      const { minimum } = blocks().find((block) => block.name === name)!
      const box = { x: 110, y: 280, ...minimum }
      const placed = await by.execute(
        `insert(${JSON.stringify({ kind: "block", block: name, parent: slides[0], box })})`,
        deck,
      )
      expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
      const size = formats[1]!.size
      const changed = await by.execute(
        `variables({size: ${JSON.stringify(size)}}); get({target:"${placed.fields.result}"}).box`,
        deck,
      )
      expect(changed.ok, JSON.stringify(changed.fields)).toBe(true)
      const frame = changed.fields.result as { x: number; w: number }
      expect(frame.w).toBeGreaterThanOrEqual(minimum.w)
      expect(frame.x + frame.w).toBeLessThanOrEqual(size.w)
    },
  )

  it.each([
    { name: "bar", variant: "stacked" },
    { name: "kpi", variant: "row" },
  ])(
    "places the $name $variant variant's defaults at its listed minimum in both formats",
    async ({ name, variant }) => {
      const theme = newDeckTheme
      const guide = await agent(formats[0]!.size).readGuide(`kit/${name}`)
      expect(guide.fields.text).toContain(`\`${variant}\` with its defaults needs`)
      for (const { name: format, size } of formats) {
        const entry = blocks(variablesOf(theme, size), theme).find((entry) => entry.name === name)!
        const { minimum } = entry.variantMinimums.find((entry) => entry.variant === variant)!
        const by = agent(size)
        const { fields } = await by.execute(`createDeck(${JSON.stringify({ format })})`)
        const { deck, slides } = fields
        const place = (w: number) =>
          by.execute(
            `insert(${JSON.stringify({ kind: "block", block: name, variant, parent: slides[0], box: { x: 120, y: 0, ...minimum, w } })})`,
            deck,
          )
        expect((await place(minimum.w - 1)).fields).toMatchObject({
          field: "box.w",
          note: expect.stringContaining(`${String(minimum.w)} px wide`),
        })
        const placed = await place(minimum.w)
        expect(placed.ok, JSON.stringify(placed.fields)).toBe(true)
        expect(ignoringEmptyPictures(placed.fields.problems ?? [])).toEqual([])
      }
    },
  )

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
          `statement: at ${String(minimum.w)} px wide this needs \\d+ px of height and a slide's body holds ${String(variablesOf(newDeckTheme, formats[0]!.size)["layout.region.body.h"])} px\\. Use shorter text, or a box at least \\d+ px wide\\.`,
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

const keepTheirHeight = ["callout-box", "definition", "kpi", "persona"]

describe("a block without a box", () => {
  const by = agent(formats[0]!.size)
  let created: { deck: string; slides: string[] }
  beforeAll(async () => {
    created = await by.made()
  })
  const claims: Readonly<Record<string, string>> = { "headline-number": "Lenders gave 90% of buyout loans" }
  const titled = (slide: string, block = "") => `
    const v = variables({})
    const title = insert({ kind: "text", parent: "${slide}", text: "${claims[block] ?? "A title"}", textStyle: "title" })
    const body = { x: v["layout.margin.side"], w: v["layout.region.body.w"], bottom: v["layout.region.body.y"] + v["layout.region.body.h"] }
    const under = get({ target: title }).box
    body.y = under.y + under.h
  `

  it.each(blocks().filter((listed) => listed.fills === undefined))(
    "places $name at the top of the slide's free body area, as tall as what it fills",
    async ({ name: block }) => {
      const { deck, slides } = created
      const answer = await by.execute(
        `
      ${titled(slides[0]!, block)}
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
      expect(box.w).toBe(size.w)
      expect(box.x).toBeGreaterThanOrEqual(body.x)
      expect(box.y).toBeGreaterThan(body.y)
      expect(box.x + box.w).toBeLessThanOrEqual(body.x + body.w)
      expect(box.y + box.h).toBeLessThanOrEqual(body.bottom + 1)
      if (keepTheirHeight.includes(block)) expect(box.h).toBe(size.h)
      else
        expect(box.y + box.h >= body.bottom - 1 || Math.abs(box.h - size.h) <= 1, JSON.stringify({ box, size })).toBe(
          true,
        )
    },
  )

  it.each(blocks().filter((listed) => listed.fills === "margins"))(
    "places $name inside the margins in both formats, leaving room for a title",
    async ({ name: block }) => {
      for (const { name: format, size } of formats) {
        const agentForSize = agent(size)
        const { deck, slides } = (await agentForSize.execute(`createDeck({ format: "${format}" })`)).fields
        const answer = await agentForSize.execute(
          `
          const place = parent => insert({ kind: "block", block: "${block}", parent })
          const empty = get({ target: place(insert({ kind: "slide" })) }).box
          ${titled(slides[0]!, block)}
          const underTitle = get({ target: place("${slides[0]}") }).box
          ;({ empty, underTitle, body })
        `,
          deck,
        )
        expect(answer.ok, JSON.stringify(answer.fields)).toBe(true)
        const { empty, underTitle, body } = answer.fields.result
        expect(empty).toMatchObject({ x: body.x, w: body.w })
        expect(empty.y).toBeGreaterThan(0)
        expect(empty.y + empty.h).toBe(size.h - empty.y)
        expect(underTitle.y).toBeGreaterThan(body.y)
        expect(underTitle.y + underTitle.h).toBe(empty.y + empty.h)
      }
    },
  )

  it.each(blocks().filter((listed) => listed.fills === "margins"))(
    "makes room under $name for a source added later and restores the map on undo",
    async ({ name: block }) => {
      const author = agent(formats[0]!.size)
      const { deck, slides } = await author.made()
      const first = await author.execute(
        `${titled(slides[0]!)}
        const map = insert({ kind: "block", block: "${block}", parent: "${slides[0]}" })
        ;({ map, box: get({ target: map }).box })`,
        deck,
      )
      const { map, box } = first.fields.result
      const second = await author.execute(
        `const v = variables({})
        const y = v["layout.region.source.y"]
        insert({ kind: "text", parent: "${slides[0]}", textStyle: "caption", text: "Source: Customer interviews",
          box: { x: v["layout.margin.side"], y, w: v["layout.region.body.w"], h: 30 } })
        const frame = get({ target: "${map}" }).box
        ;({ bottom: frame.y + frame.h, y, gap: v["gap.group"] })`,
        deck,
      )
      expect(second.ok, JSON.stringify(second.fields)).toBe(true)
      const { bottom, y, gap } = second.fields.result
      expect(bottom).toBe(y - gap)
      expect(second.fields.problems ?? []).toEqual([])
      expect((await author.undoRun(deck, String(second.fields.runId))).ok).toBe(true)
      expect((await author.execute(`get({ target: "${map}" }).box`, deck)).fields.result).toEqual(box)
    },
  )

  it.each(blocks().filter((listed) => listed.fills === "slide"))(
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
    for (const { id: style } of offeredStyles)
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
