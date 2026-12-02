import { describe, expect, it } from "vitest"

import { blocksByNeed } from "../blocks/block-list.js"
import type { Need } from "../blocks/needs.js"
import { formats, style, styles, type Style } from "../index.js"
import { cards, sheetsOf } from "./cards.js"
import { layersOf } from "./layers.js"
import { measures } from "./measures/index.js"
import { variantsOf } from "./samples.js"
import { standing, verdictsOf } from "./verdicts.js"

const round = (value: number) => Math.round(value * 1000) / 1000

function testMeasures(name: string, all: ReturnType<typeof cards>, look?: Style) {
  const looks = look === undefined ? styles : [look]
  const where = look === undefined ? "in every style and format" : `in ${look.id} in every format`
  it(`computes every measure on the ${name} card inside its expert range ${where}`, () => {
    const card = all.get(name)
    expect(card, `${name} has no card`).toBeDefined()
    const code = measures[name] ?? {}
    const onCard = new Set(card?.measures.map(({ id }) => id))
    const examples = () =>
      looks.flatMap(({ id: style, theme }) =>
        formats.map((format) => ({ style, format, layers: layersOf(name, theme, format) })),
      )
    let drawn: ReturnType<typeof examples> | undefined
    const faults = [
      ...Object.keys(code)
        .filter((id) => !onCard.has(id))
        .map((id) => `${id} is measured in src/testing/measures/${name}.ts but is not on the card`),
      ...(card?.measures ?? []).flatMap(({ id, how, min, max, unit }) => {
        const measure = code[id]
        if (measure === undefined)
          return [`${id} has no code in src/testing/measures/${name}.ts. Write it from its how, or fix the how: ${how}`]
        return (drawn ??= examples()).flatMap(({ style, format, layers }) => {
          const values = measure(layers, format.size)
          if (values.length === 0) return [`${id} measured nothing in ${style} ${format.name}`]
          return values
            .filter((value) => !(value >= min && value <= max))
            .map(
              (value) =>
                `${id} is ${String(round(value))} ${unit} in ${style} ${format.name}, outside ${String(min)} to ${String(max)}`,
            )
        })
      }),
    ]
    expect(faults).toEqual([])
  })
}

export function testMeasuresInStyle(name: string, styleId: string) {
  const look = style(styleId)
  if (look === undefined) throw new Error(`Unknown quality card style ${styleId}`)
  testMeasures(name, cards(), look)
}

export const testQualityCards = (need: Need) =>
  describe(`every ${need} block passes its quality card`, () => {
    const all = cards()
    const names = blocksByNeed[need].map(({ name }) => name)

    it("gives every block a card", () => {
      expect(names.filter((name) => !all.has(name))).toEqual([])
    })

    for (const name of names) {
      if (name !== "calendar-heat-map") testMeasures(name, all)

      it(`holds a yes to every rule on the ${name} checklist from judges of two vendors, for the current block and card`, () => {
        const filed = verdictsOf(name)
        const judged = new Set(["wide", ...filed.map(({ verdict }) => verdict.format ?? "wide")])
        for (const format of formats.filter(({ name }) => judged.delete(name))) {
          const problems = sheetsOf(name, all, format)
            .filter(({ variant, defaultSample }) => format.name === "wide" || variant === undefined || defaultSample)
            .flatMap((sheet) => standing(sheet, filed))
          expect(problems, format.name).toEqual([])
        }
        expect([...judged], "unknown verdict formats").toEqual([])
        expect(
          filed.filter(({ verdict }) => verdict.variant !== undefined && !variantsOf(name).includes(verdict.variant)),
          "unknown verdict variants",
        ).toEqual([])
      })
    }
  })
