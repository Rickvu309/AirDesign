import fc from "fast-check"
import { expect, it } from "vitest"

import { BlockPropertyError } from "./block-props.js"
import { blockDefinitions } from "./catalog/index.js"
import { decimalPlaces } from "./decimal-places.js"
import { block, formats, style } from "./index.js"

const { theme } = style("consulting")!
const { size } = formats[0]!

type Path = readonly (string | number)[]

function numberPaths(value: unknown, at: Path = []): readonly Path[] {
  if (typeof value === "number") return [at]
  if (Array.isArray(value)) return value.flatMap((each, i) => numberPaths(each, [...at, i]))
  if (typeof value === "object" && value !== null)
    return Object.entries(value).flatMap(([key, each]) => numberPaths(each, [...at, key]))
  return []
}

function listPaths(value: unknown, at: Path = []): readonly Path[] {
  if (Array.isArray(value)) return [at, ...value.flatMap((each, i) => listPaths(each, [...at, i]))]
  if (typeof value === "object" && value !== null)
    return Object.entries(value).flatMap(([key, each]) => listPaths(each, [...at, key]))
  return []
}

function replaced(value: unknown, [step, ...rest]: Path, swap: (old: unknown) => unknown): unknown {
  if (step === undefined) return swap(value)
  if (Array.isArray(value)) return value.map((each, i) => (i === step ? replaced(each, rest, swap) : each))
  const record = value as Record<string, unknown>
  return { ...record, [step]: replaced(record[step], rest, swap) }
}

const scaled = (value: unknown, by: number): unknown =>
  typeof value === "number"
    ? value * by
    : Array.isArray(value)
      ? value.map((each) => scaled(each, by))
      : typeof value === "object" && value !== null
        ? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, scaled(each, by)]))
        : value

const largest = (value: unknown) => Math.max(0, ...numberPaths(value).map((at) => Math.abs(Number(read(value, at)))))
const read = (value: unknown, at: Path): unknown =>
  at.reduce<unknown>((inside, step) => (inside as Record<string | number, unknown>)[step], value)

const numbered = [...blockDefinitions.values()]
  .map((definition) => ({
    name: definition.name,
    props: Object.fromEntries(Object.entries(definition.props).map(([key, { default: value }]) => [key, value])),
  }))
  .filter(({ props }) => numberPaths(props).length > 0 || listPaths(props).length > 0)

const value = fc.double({ min: -1e15, max: 1e15, noNaN: true })

const mutation = fc.oneof(
  fc.record({ kind: fc.constant("number" as const), pick: fc.nat(), to: value }),
  fc.record({ kind: fc.constant("scale" as const), pick: fc.nat(), to: fc.double({ min: 0.5, max: 1, noNaN: true }) }),
  fc.record({ kind: fc.constant("shrink" as const), pick: fc.nat(), to: fc.double({ min: 1e-300, max: 1e-6 }) }),
  fc.record({ kind: fc.constant("list" as const), pick: fc.nat(), to: fc.constantFrom([], null) }),
)

type Mutation = typeof mutation extends fc.Arbitrary<infer M> ? M : never

function mutated(props: Readonly<Record<string, unknown>>, { kind, pick, to }: Mutation) {
  if (kind === "list") {
    const lists = listPaths(props)
    return lists.length === 0 ? props : replaced(props, lists[pick % lists.length]!, () => to)
  }
  const numbers = numberPaths(props)
  if (numbers.length === 0) return props
  const at = numbers[pick % numbers.length]!
  if (kind === "number") return replaced(props, at, () => to)
  const field = at[0]!
  const most = largest(props[field])
  return most === 0 ? props : replaced(props, [field], (old) => scaled(old, kind === "scale" ? (to * 1e15) / most : to))
}

function outcome(name: string, props: unknown) {
  try {
    block(name, props, { theme, size })
    return "drawn"
  } catch (error) {
    if (error instanceof BlockPropertyError) return "refused"
    return `${name} threw ${String(error)} for ${JSON.stringify(props)}`
  }
}

it("draws or refuses by field for any one number, scale or list an agent gives a block", () => {
  fc.assert(
    fc.property(fc.constantFrom(...numbered), mutation, ({ name, props }, change) => {
      expect(outcome(name, mutated(props, change))).toMatch(/^(drawn|refused)$/u)
    }),
    { numRuns: 300 },
  )
}, 60_000)

it("prints any value a block accepts with at most 100 places that keep its 12 significant digits", () => {
  const printable = fc.oneof(
    fc.constant(0),
    fc.double({ min: 1e-12, max: 1e15, noNaN: true }),
    fc.double({ min: -1e15, max: -1e-12, noNaN: true }),
  )
  fc.assert(
    fc.property(printable, (given) => {
      const places = decimalPlaces(given)
      const kept = Number(Math.abs(given).toPrecision(12))
      expect(places).toBeGreaterThanOrEqual(0)
      expect(places).toBeLessThanOrEqual(100)
      expect(Number(kept.toFixed(places))).toBe(kept)
    }),
    { numRuns: 2000 },
  )
})
