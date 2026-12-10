import { BlockPropertyError, BuildBudgetError, buildSteps, clipped, stepsOf } from "../tree/index.js"
import { UndrawableError } from "./laid-out.js"
import { BlankPartError, RepeatedPartError } from "./template-joins.js"

type Sent = Readonly<Record<string, unknown>>

const measureSteps = buildSteps / 2

const heavy = (error: unknown) =>
  error !== undefined &&
  (error instanceof BuildBudgetError ||
    error instanceof UndrawableError ||
    (error instanceof BlockPropertyError && error.field === "box") ||
    !(error instanceof BlockPropertyError))

function longestList(sent: Sent, schema: Sent) {
  return Object.entries(sent)
    .filter(
      (entry): entry is [string, readonly unknown[]] => Object.hasOwn(schema, entry[0]) && Array.isArray(entry[1]),
    )
    .filter(([, list]) => list.length > 1)
    .toSorted(([, left], [, right]) => right.length - left.length)[0]
}

function mostThatDraws(length: number, draws: (count: number) => boolean): number {
  if (!draws(1)) return 0
  let fits = 1
  let fails = length
  while (fits * 2 < fails && draws(fits * 2)) fits *= 2
  if (fits * 2 >= length && length - 1 > fits && draws(length - 1)) return length - 1
  fails = Math.min(fails, fits * 2)
  while (fails - fits > 1) {
    const middle = Math.floor((fits + fails) / 2)
    if (draws(middle)) fits = middle
    else fails = middle
  }
  return fits
}

const plain = (value: unknown): unknown =>
  typeof value === "number"
    ? 1
    : Array.isArray(value)
      ? value.map(plain)
      : typeof value === "object" && value !== null
        ? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, plain(each)]))
        : value

function tooMany(block: string, sent: Sent, schema: Sent, error: BlockPropertyError, draw: (props: Sent) => unknown) {
  const found = longestList(sent, schema)
  if (found === undefined) return error
  const [key, list] = found
  let spent = 0
  const tried = (given: readonly unknown[], limit = measureSteps - spent) => {
    if (limit <= 0) return new BuildBudgetError(block, limit)
    try {
      const { work, refused } = stepsOf(block, () => draw({ ...sent, [key]: given }), limit)
      spent += work
      return refused
    } catch (thrown) {
      return thrown
    }
  }
  const first = new Map<number, unknown>()
  const draws = (count: number) => {
    const refused = tried(list.slice(0, count))
    first.set(count, refused)
    return !heavy(refused)
  }
  if (error instanceof UndrawableError) {
    const refused = tried(list.map(plain))
    if (!heavy(refused) || refused instanceof BuildBudgetError) return error
  }
  const fits = mostThatDraws(list.length, draws)
  const drawn = first.get(fits) === undefined || tried(list.slice(list.length - fits), measureSteps / 2) === undefined
  if (fits === 0 || !drawn) return error
  const note = `${block}: ${key} has ${list.length.toLocaleString("en-US")} items, more than one ${block} can draw here; ${String(fits)} fit. Split ${key} across blocks of ${String(fits)} or fewer.`
  return error instanceof BuildBudgetError
    ? new BuildBudgetError(block, buildSteps, key, note)
    : new BlockPropertyError(key, note)
}

function repeated(block: string, sent: Sent, schema: Sent, error: RepeatedPartError) {
  for (const [key, list] of Object.entries(sent)) {
    if (!Object.hasOwn(schema, key) || !Array.isArray(list)) continue
    const items = list.map((item) => JSON.stringify(item))
    const again = items.findIndex((item, at) => items.indexOf(item) !== at)
    if (again !== -1)
      return new BlockPropertyError(
        `${key}[${String(again)}]`,
        `${block}: ${key}[${String(again)}] repeats ${key}[${String(items.indexOf(items[again]!))}]; remove it or make it different.`,
      )
  }
  return error
}

function blankAt(value: unknown, at: string): string | undefined {
  if (typeof value === "string") return value !== "" && value.trim() === "" ? at : undefined
  if (Array.isArray(value)) return value.map((each, index) => blankAt(each, `${at}[${String(index)}]`)).find(Boolean)
  if (typeof value === "object" && value !== null)
    return Object.entries(value)
      .map(([key, each]) => blankAt(each, `${at}.${key}`))
      .find(Boolean)
  return undefined
}

function blank(block: string, sent: Sent, schema: Sent, error: BlankPartError) {
  const path = Object.entries(sent)
    .filter(([key]) => Object.hasOwn(schema, key))
    .map(([key, value]) => blankAt(value, key))
    .find(Boolean)
  return path === undefined
    ? error
    : new BlockPropertyError(path, `${block}: ${path} is only spaces; write words in it.`)
}

export function sentWords<T>(
  block: string,
  raw: unknown,
  schema: Sent,
  build: () => T,
  draw: (props: Sent) => unknown,
  held: unknown = raw,
): T {
  try {
    return build()
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
    const sent = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Sent) : {}
    const named =
      error instanceof BuildBudgetError || error instanceof UndrawableError
        ? tooMany(block, sent, schema, error, draw)
        : error instanceof RepeatedPartError
          ? repeated(block, sent, schema, error)
          : error instanceof BlankPartError
            ? blank(block, sent, schema, error)
            : error
    named.message = clipped(named.message, sent, held)
    throw named
  }
}
