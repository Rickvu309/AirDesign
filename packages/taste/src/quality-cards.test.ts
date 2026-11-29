import { describe, expect, it } from "vitest"

import { blocks, formats, styles } from "./index.js"
import { cards, sheetOf } from "./testing/cards.js"
import { layersOf } from "./testing/layers.js"
import { measures } from "./testing/measures/index.js"
import { standing, verdictsOf } from "./testing/verdicts.js"

const all = cards()
const round = (value: number) => Math.round(value * 1000) / 1000

describe("every block passes its quality card", () => {
  it("gives every block a card", () => {
    expect(blocks().flatMap(({ name }) => (all.has(name) ? [] : [name]))).toEqual([])
  })

  for (const { name } of blocks()) {
    it(`computes every measure on the ${name} card inside its expert range in every style and format`, () => {
      const card = all.get(name)
      expect(card, `${name} has no card`).toBeDefined()
      const code = measures[name] ?? {}
      const onCard = new Set(card?.measures.map(({ id }) => id))
      const examples = () =>
        styles.flatMap(({ id: style, theme }) =>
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
            return [
              `${id} has no code in src/testing/measures/${name}.ts. Write it from its how, or fix the how: ${how}`,
            ]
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

    it(`holds a yes to every rule on the ${name} checklist from judges of two vendors, for the current block and card`, () => {
      expect(standing(sheetOf(name, all), verdictsOf(name))).toEqual([])
    })
  }
})
