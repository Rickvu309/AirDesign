import { type IntentColor, type IntentRange, paragraphAligns, weightNames } from "../model/index.js"
import { integer, list, object, words } from "../model/index.js"
import { type Field, choice, field, flag, limits, number, pickFrom } from "../model/index.js"

export const wordLooksOf = (color: Field<IntentColor>, font: Field<string>) => ({
  color,
  size: number(1, 2_000),
  font,
  weight: choice(weightNames),
  letterSpacing: number(-100, 100),
  case: choice(["none", "upper", "lower", "title"]),
  italic: flag(),
  underline: flag(),
  strike: flag(),
})

export function rangesOf(wordLooks: ReturnType<typeof wordLooksOf>): Field<readonly IntentRange[]> {
  const looks = { ...wordLooks, align: choice(paragraphAligns) }
  return field(
    {
      type: "array",
      minItems: 1,
      maxItems: limits.spans,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["find"],
        properties: {
          find: { type: "string" },
          nth: { type: "integer", minimum: 1, maximum: limits.valueBytes },
          ...Object.fromEntries(Object.entries(looks).map(([name, each]) => [name, each.schema])),
        },
      },
    },
    list(
      object(
        { find: words(limits.valueBytes, 1) },
        { nth: integer(1, limits.valueBytes), ...pickFrom(looks, Object.keys(looks) as (keyof typeof looks)[]) },
      ),
      limits.spans,
      1,
    ),
  )
}
