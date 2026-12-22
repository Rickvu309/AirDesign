import * as doom from "@airdesign/doom"
import { expect, it } from "vitest"

import { block, formats, lineProblems, problemRules, styles } from "../../../index.js"
import { notedDraw } from "../../../testing/noted-draw.js"

const estimate = doom.measureWith({})
const example = {
  heading: "Payments always check the balance and can send a receipt",
  subject: "Payments",
  actors: [{ name: "Account holder" }],
  cases: [{ name: "Make a payment" }, { name: "Check the balance" }, { name: "Send a receipt" }],
  associations: [{ actor: "Account holder", goal: "Make a payment" }],
  relations: [
    { from: "Make a payment", to: "Check the balance", kind: "include" },
    { from: "Send a receipt", to: "Make a payment", kind: "extend" },
  ],
}

function draw(props: object, format = formats[0]!, theme = styles[0]!.theme) {
  const { size } = format
  const {
    doom: deck,
    slides: [slide],
  } = doom.doomFromTree({
    size,
    theme,
    slides: [{ children: [block("use-case", props, { size, theme })] }],
  })
  const nodes = [...deck.nodes.values()]
  const named = (name: string) => nodes.find((node) => doom.propOf(node, "name") === name)
  return { deck, slide: slide!, named }
}

it("draws the subject and goals and points dashed open arrows in UML direction", () => {
  const { named } = draw(example)
  const subject = named("Subject: Payments")
  const pay = named("Goal: Make a payment")
  const check = named("Goal: Check the balance")
  const receipt = named("Goal: Send a receipt")
  const actor = named("Actor: Account holder")
  expect(doom.parentOf(pay)?.id).toBe(subject?.id)
  expect(doom.parentOf(actor)?.id).not.toBe(subject?.id)
  expect(doom.propOf(pay, "geometry")).toEqual({ kind: "ellipse" })
  const include = named("Include: Make a payment → Check the balance")
  const extend = named("Extend: Send a receipt → Make a payment")
  for (const [line, from, to, keyword] of [
    [include, pay, check, "include"],
    [extend, receipt, pay, "extend"],
  ] as const) {
    expect(doom.propOf(line, "stroke")?.dash).toBe("dash")
    expect(doom.propOf(line, "geometry")).toMatchObject({
      kind: "line",
      start: { node: from?.id },
      end: { node: to?.id },
      arrows: ["none", "arrow"],
    })
    const words = named(`${doom.propOf(line, "name")} label`) ?? line
    expect(doom.propOf(words, "text")?.chars).toBe(`«${keyword}»`)
  }
  const association = named("Association: Account holder → Make a payment")
  expect(doom.propOf(association, "geometry")).toMatchObject({ kind: "line", arrows: ["none", "none"] })
  expect(doom.propOf(association, "text")).toBeUndefined()
  expect(named("Notation key")).toBeUndefined()
})

it("notes a missing UML relationship, a loose goal and an idle actor, and keeps the sample to its own subject", () => {
  expect(notedDraw("use-case", {}).notes).toEqual([])
  const one = notedDraw("use-case", {
    ...example,
    cases: example.cases.slice(0, 2),
    relations: example.relations.slice(0, 1),
  })
  expect(one).toMatchObject({ refused: undefined, problems: [] })
  expect(one.notes).toEqual([
    {
      field: "relations",
      code: "block-form",
      note: expect.stringMatching(/«include» and «extend».*system-context.*sequence-diagram/),
    },
  ])
  const loose = notedDraw("use-case", { ...example, associations: [] })
  expect(loose).toMatchObject({ refused: undefined, problems: [] })
  expect(loose.notes.map(({ field, code }) => [field, code])).toEqual([
    ["associations", "block-form"],
    ["cases", "block-form"],
  ])
  expect(() => draw({ subject: "Systems and neighbours" })).toThrow(/system-context.*sequence-diagram/)
  expect(() =>
    draw({
      ...example,
      relations: [{ from: "Make a payment", to: "Make a payment", kind: "include" }, example.relations[1]],
    }),
  ).toThrow(/distinct/)
})

it("fits representative and smallest diagrams in every style and format", () => {
  for (const { theme } of styles) {
    for (const format of formats) {
      for (const props of [{}, example]) {
        const { deck, slide } = draw(props, format, theme)
        const layers = doom.resolveSlide(deck, slide, estimate)
        expect(doom.slideLayoutProblems(deck, slide, layers, estimate, problemRules)).toEqual([])
        expect(lineProblems(deck, layers)).toEqual([])
        const ellipses = layers.flatMap((root) =>
          root.children.flatMap((part) =>
            part.children.flatMap((child) => child.children.filter(({ geometry }) => geometry?.kind === "ellipse")),
          ),
        )
        expect(ellipses).toHaveLength(props === example ? 3 : 6)
        expect(new Set(ellipses.map(({ box }) => box.h)).size).toBe(1)
      }
    }
  }
})

it("fits a three-goal diagram in the card’s minimum box", () => {
  const room = { w: 1080, h: 440 }
  const minimum = {
    ...example,
    heading: "Replacements check the balance and can send receipts",
    actors: [{ name: "Administrator" }],
    cases: [{ name: "Confirm replacement" }, ...example.cases.slice(1)],
    associations: [{ actor: "Administrator", goal: "Confirm replacement" }],
    relations: [
      { ...example.relations[0], from: "Confirm replacement" },
      { ...example.relations[1], to: "Confirm replacement" },
    ],
  }
  for (const { theme } of styles) {
    for (const { size } of formats) {
      const root = block("use-case", minimum, { size, theme, room, free: room.h })
      const { doom: deck, slides } = doom.doomFromTree({
        size,
        theme,
        slides: [{ children: [root] }],
      })
      const [drawing] = doom.resolveSlide(deck, slides[0]!, estimate)
      expect(
        drawing?.box.h,
        JSON.stringify(
          drawing?.children.map(({ box, text }) => [
            box.h,
            text?.lines.map(({ runs }) => runs.map(({ text }) => text).join("")),
          ]),
        ),
      ).toBeLessThanOrEqual(room.h)
    }
  }
})

it("shows a secondary actor participating in the same goal and preserves an extension condition", () => {
  const { deck, slide, named } = draw({
    ...example,
    actors: [...example.actors, { name: "Payment bank", side: "secondary" }],
    associations: [...example.associations, { actor: "Payment bank", goal: "Make a payment" }],
    relations: [example.relations[0], { ...example.relations[1], condition: "on request" }],
  })
  expect(doom.propOf(named("Condition: Extend: Send a receipt → Make a payment"), "text")?.chars).toMatch(
    /\{on\s+request\}/u,
  )
  const layers = doom.resolveSlide(deck, slide, estimate)
  expect(doom.slideLayoutProblems(deck, slide, layers, estimate, problemRules)).toEqual([])
  expect(lineProblems(deck, layers)).toEqual([])
})

it.each(styles.map(({ id, theme }) => ({ id, theme })))(
  "grows the system boundary to the bottom of a full slide body in $id",
  ({ theme }) => {
    const size = formats[0]!.size
    const room = { w: 1680, h: 680 }
    const { doom: fold, slides } = doom.doomFromTree({
      theme,
      size,
      slides: [{ children: [block("use-case", {}, { theme, size, room })] }],
    })
    const layers = doom.resolveSlide(fold, slides[0]!, doom.measureWith({}))
    const whole = layers[0]!.box
    const diagram = layers[0]!.children[1]!.box
    const subject = layers[0]!.children[1]!.children.find(
      (node) => doom.propOf(fold.nodes.get(doom.readNodeId(node.id)!), "name") === "Subject: Returns portal",
    )!.box
    expect(whole.h).toBeLessThanOrEqual(room.h)
    expect(whole.h - (diagram.y + subject.y + subject.h)).toBeLessThanOrEqual(8)
    expect(whole.h).toBeGreaterThanOrEqual(room.h - 16)
  },
)

it("notes a seventh goal, refuses it in px and refuses a ninth it cannot search", () => {
  const goals = (count: number) => {
    const cases = Array.from({ length: count }, (_, at) => ({ name: `Goal ${String(at + 1)}` }))
    const half = Math.ceil(count / 2)
    return {
      ...example,
      cases,
      associations: cases.slice(0, half).map(({ name }) => ({ actor: "Account holder", goal: name })),
      relations: cases.slice(half).map(({ name }, at) => ({ from: name, to: cases[at]!.name, kind: "extend" })),
    }
  }
  const seven = notedDraw("use-case", goals(7))
  expect(seven.notes).toContainEqual({
    field: "cases",
    code: "block-count",
    note: expect.stringContaining("7 use cases are more than the 6"),
  })
  expect(seven.refused).toMatch(/^box: .*px of height/)
  expect(notedDraw("use-case", goals(9)).refused).toMatch(/^cases: .*up to 8 use cases/)
})
