import { afterAll, beforeAll, describe, expect, it } from "vitest"

import { blocksByNeed } from "../catalog/block-list.js"
import type { Need } from "../variables/index.js"
import { formats, style, type Style } from "../index.js"
import { cards, sheetVariantsOf } from "./cards.js"
import { layersOf } from "./layers.js"
import { measures } from "./measures/index.js"
import { sampleOf, variantsOf } from "./samples.js"
import { sweptStyles } from "./swept-styles.js"
import { verdictsOf } from "./verdicts.js"

const round = (value: number) => Math.round(value * 1000) / 1000

function testMeasures(name: string, all: ReturnType<typeof cards>, look?: Style) {
  const looks = look === undefined ? sweptStyles : [look]
  const where = look === undefined ? "in every swept style and format" : `in ${look.id} in every format`
  describe(name, () => {
    const card = all.get(name)
    const code = measures[name] ?? {}
    const variants = sheetVariantsOf(name)
    const examples: {
      style: string
      format: (typeof formats)[number]
      variant: string | undefined
      layers: ReturnType<typeof layersOf>
    }[] = []
    if (card?.measures.some(({ id }) => code[id] !== undefined)) {
      for (const { id: style, theme } of looks) {
        beforeAll(() => {
          for (const format of formats) {
            for (const variant of variants) {
              if (format.name !== "wide" && variant !== undefined && sampleOf(name, variant).size === "poster") continue
              examples.push({ style, format, variant, layers: layersOf(name, theme, format, variant) })
            }
          }
        })
      }
    }
    afterAll(() => {
      examples.length = 0
    })
    it(`computes every measure on the ${name} card inside its expert range ${where}`, () => {
      expect(card, `${name} has no card`).toBeDefined()
      const onCard = new Set(card?.measures.map(({ id }) => id))
      const faults = [
        ...Object.keys(code)
          .filter((id) => !onCard.has(id))
          .map((id) => `${id} is measured in src/testing/measures/${name}.ts but is not on the card`),
        ...(card?.measures ?? []).flatMap(({ id, how, min, max, unit, applicability }) => {
          const measure = code[id]
          if (measure === undefined)
            return [
              `${id} has no code in src/testing/measures/${name}.ts. Write it from its how, or fix the how: ${how}`,
            ]
          return examples.flatMap(({ style, format, variant, layers }) => {
            if (applicability !== undefined && !applicability.includes(variant ?? "default")) return []
            const sheet = [style, format.name, variant].filter(Boolean).join(" ")
            const values = measure(layers, format.size)
            if (values.length === 0) return [`${id} measured nothing in ${sheet}`]
            return values
              .filter((value) => !(value >= min && value <= max))
              .map(
                (value) =>
                  `${id} is ${String(round(value))} ${unit} in ${sheet}, outside ${String(min)} to ${String(max)}`,
              )
          })
        }),
      ]
      expect(faults).toEqual([])
    })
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

      it(`files ${name} verdicts only for known formats and variants`, () => {
        const filed = verdictsOf(name)
        const judged = new Set(["wide", ...filed.map(({ verdict }) => verdict.format ?? "wide")])
        for (const { name } of formats) judged.delete(name)
        expect([...judged], "unknown verdict formats").toEqual([])
        expect(
          filed.filter(({ verdict }) => verdict.variant !== undefined && !variantsOf(name).includes(verdict.variant)),
          "unknown verdict variants",
        ).toEqual([])
      })
    }
  })
