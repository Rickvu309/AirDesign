import * as doom from "@airdesign/doom"
import { guide } from "@airdesign/taste"
import { expect, it } from "vitest"

const look = guide("look", "deck")!.markdown
const named = new Set([...look.matchAll(/`([^`\n]+)`/g)].flatMap(([, code]) => code!.match(/[A-Za-z0-9-]+/g) ?? []))
const written = new Set(
  [...look.matchAll(/-?\d[\d,]*(?:\.\d+)?/g)].map(([figure]) => Number(figure.replaceAll(",", ""))),
)

const schemas = doom.intentsSchema.$defs.change.properties as Readonly<Record<string, unknown>>

function partsOf(schema: unknown): readonly Readonly<Record<string, unknown>>[] {
  if (typeof schema !== "object" || schema === null) return []
  return [schema as Record<string, unknown>, ...Object.values(schema).flatMap(partsOf)]
}

const missing = (wanted: readonly (string | number)[], held: ReadonlySet<string | number>) =>
  wanted.filter((each) => !held.has(each))

it("names every look field of every kind", () => {
  for (const kind of doom.nodeKinds)
    expect(missing(doom.lookFieldsOf("update", kind), named), `fields of ${kind}`).toEqual([])
  expect(missing(doom.nodeKinds, named), "kinds").toEqual([])
})

it("names every value a look field chooses from", () => {
  for (const field of doom.lookNames) {
    const values = partsOf(schemas[field]).flatMap((part) =>
      Array.isArray(part.enum) ? (part.enum as readonly unknown[]) : "const" in part ? [part.const] : [],
    )
    expect(
      missing(
        values.filter((value) => typeof value === "string"),
        named,
      ),
      `values of ${field}`,
    ).toEqual([])
  }
  expect(missing(doom.colorVars, named), "theme colours").toEqual([])
})

it("writes every limit a look field holds", () => {
  for (const field of doom.lookNames) {
    const limits = partsOf(schemas[field]).flatMap((part) =>
      [part.minimum, part.maximum, part.minItems, part.maxItems, part.maxLength].filter(
        (limit) => typeof limit === "number",
      ),
    )
    expect(missing(limits, written), `limits of ${field}`).toEqual([])
  }
})
