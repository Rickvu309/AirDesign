import { limits } from "@airdesign/doom"

import type { Property, Schema } from "../block-props.js"

const absent = Symbol("absent")
type Axis = readonly unknown[]

export const hardTexts: Axis = [
  "",
  " ",
  "    ",
  "\t",
  "\n",
  "  padded  ",
  "first line\nsecond line",
  "first\rsecond",
  "first second",
  "first\u2029second",
  "Launch 🚀 day 👩‍👩‍👧 now",
  "مرحبا بالعالم الجديد",
  "Café résumé",
  "bad\u0007bell",
  "Lorem ipsum dolor sit amet ".repeat(60).trim(),
  "x".repeat(limits.valueBytes + 1),
]

const pictures: Axis = ["", "a".repeat(64), "f".repeat(64), "https://example.com/a.png", 7]

function listAxis(property: Property<never>): Axis {
  const fallback = property.default as readonly unknown[]
  const one = typeof fallback[0] === "string" ? fallback[0] : "One"
  const many = (count: number) => Array.from({ length: count }, (_, at) => `${one} ${String(at + 1)}`)
  return [[], [one], fallback, many(8), many(64), [one, one], ["", one], [one, "two\nlines"], [3], "one", null]
}

export function axisOf(property: Property<never>): Axis {
  const values =
    property.options !== undefined
      ? [...property.options, "not an option", 1]
      : property.pictures !== undefined
        ? pictures
        : Array.isArray(property.default)
          ? listAxis(property)
          : typeof property.default === "string"
            ? [...hardTexts, 3, null]
            : [property.default, null, "text", -1, 0.5, 1e16]
  return [absent, ...values]
}

const oddProps: Axis = [undefined, null, [], "text", 3, { unknown: "x" }]

export function propSets(schema: Schema, most = 400): readonly unknown[] {
  const names = Object.keys(schema)
  const axes = names.map((name) => axisOf(schema[name] as Property<never>))
  const size = axes.reduce((product, axis) => product * axis.length, 1)
  const sets: Record<string, unknown>[] = []
  const put = (values: readonly unknown[]) =>
    sets.push(Object.fromEntries(names.flatMap((name, at) => (values[at] === absent ? [] : [[name, values[at]]]))))
  if (size <= most) {
    const walk = (at: number, values: readonly unknown[]): void => {
      if (at === names.length) return void put(values)
      for (const value of axes[at]!) walk(at + 1, [...values, value])
    }
    walk(0, [])
  } else {
    put(names.map(() => absent))
    axes.forEach((axis, at) => {
      for (const value of axis.slice(1)) put(names.map((_, other) => (other === at ? value : absent)))
    })
    for (const text of hardTexts) put(axes.map((axis) => (axis.includes(text) ? text : absent)))
  }
  return [...sets, ...oddProps, ...(names.length === 0 ? [] : [{ [names[0]!]: null }, { [names[0]!]: 5 }])]
}
