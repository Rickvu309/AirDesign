import { BlockPropertyError, BuildBudgetError, buildSteps, clipped, stepsOf } from "../tree/index.js"
import { UndrawableError } from "./laid-out.js"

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

function drawsWith(block: string, sent: Sent, key: string, list: readonly unknown[], draw: (props: Sent) => unknown) {
  try {
    return !heavy(stepsOf(block, () => draw({ ...sent, [key]: list })).refused)
  } catch {
    return false
  }
}

function tooMany(block: string, sent: Sent, schema: Sent, error: BlockPropertyError, draw: (props: Sent) => unknown) {
  const found = longestList(sent, schema)
  if (found === undefined) return error
  const [key, list] = found
  let spent = 0
  const draws = (count: number) => {
    if (spent > measureSteps) return false
    try {
      const { work, refused } = stepsOf(block, () => draw({ ...sent, [key]: list.slice(0, count) }))
      spent += work
      return !heavy(refused)
    } catch {
      return false
    }
  }
  if (error instanceof UndrawableError && drawsWith(block, sent, key, list.map(plain), draw)) return error
  const fits = mostThatDraws(list.length, draws)
  if (fits === 0) return error
  const note = `${block}: ${key} has ${list.length.toLocaleString("en-US")} items, more than one ${block} can draw here; ${String(fits)} fit. Split ${key} across blocks of ${String(fits)} or fewer.`
  return error instanceof BuildBudgetError
    ? new BuildBudgetError(block, buildSteps, key, note)
    : new BlockPropertyError(key, note)
}

export function sentWords<T>(
  block: string,
  raw: unknown,
  schema: Sent,
  build: () => T,
  draw: (props: Sent) => unknown,
): T {
  try {
    return build()
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
    const sent = typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Sent) : {}
    const named =
      error instanceof BuildBudgetError || error instanceof UndrawableError
        ? tooMany(block, sent, schema, error, draw)
        : error
    named.message = clipped(named.message, sent)
    throw named
  }
}
