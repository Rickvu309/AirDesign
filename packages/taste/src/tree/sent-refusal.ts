import { bytesOf, limits } from "@airdesign/doom"

import { BlockPropertyError, PartPropertyError } from "./property-error.js"
import { fixedFacts } from "./fixed-facts.js"
import {
  counted,
  cut,
  pathWords,
  sentLeaves,
  setAt,
  type Path,
  type TextLeaf,
  textLeaves,
  timesIn,
  unsafeWords,
} from "./sent-paths.js"

const ownFields = new Set(["box", "box.w", "box.h", "block", "props"])
const rootOf = (field: string) => field.split(/[.[]/u)[0]!
const tries = fixedFacts.refusalMeasureTries

type Overflow = { readonly leaf: TextLeaf; readonly most: number }

function overflowOf(error: PartPropertyError, sent: readonly TextLeaf[]): Overflow | undefined {
  const parts = textLeaves(error.value)
  const long = parts.find(({ text }) => bytesOf(text) > limits.valueBytes)
  const whole = long?.text ?? JSON.stringify(error.value) ?? ""
  const over = bytesOf(whole) - limits.valueBytes
  if (over <= 0) return undefined
  const spaced = (text: string) => text.replace(/\s+/gu, " ").toLowerCase()
  const inside = (text: string) => spaced(long === undefined ? JSON.stringify(text.trim()).slice(1, -1) : text.trim())
  const folded = spaced(whole)
  const leaf = sent
    .filter(({ text }) => text.trim().length > 1 && folded.includes(inside(text)))
    .toSorted((left, right) => bytesOf(right.text) - bytesOf(left.text))[0]
  if (leaf === undefined) return undefined
  const times = Math.max(1, timesIn(folded, inside(leaf.text)))
  return { leaf, most: Math.max(0, bytesOf(leaf.text) - Math.ceil(over / times)) }
}

function measured(
  first: Overflow,
  props: object,
  sent: (props: object) => readonly TextLeaf[],
  retry: (props: object) => unknown,
): number {
  let most = first.most
  for (let left = tries; left > 0; left -= 1) {
    const trial = setAt(props, first.leaf.path, cut(first.leaf.text, most)) as object
    const refused = retry(trial)
    if (!(refused instanceof PartPropertyError)) return most
    const next = overflowOf(refused, sent(trial))
    if (next === undefined || pathWords(next.leaf.path) !== pathWords(first.leaf.path)) return most
    most = next.most
  }
  return most
}

function shared(paths: readonly Path[]): Path {
  const [first = [], ...rest] = paths
  let length = 0
  while (length < first.length && rest.every((path) => path[length] === first[length])) length += 1
  return first.slice(0, length)
}

export function sentRefusal(
  block: string,
  schema: Readonly<Record<string, unknown>>,
  raw: unknown,
  props: object,
  error: BlockPropertyError,
  retry: (props: object) => unknown,
): BlockPropertyError {
  const root = rootOf(error.field)
  if (!(error instanceof PartPropertyError) && (ownFields.has(error.field) || Object.hasOwn(schema, root))) return error
  const keys = new Set(
    typeof raw === "object" && raw !== null ? Object.keys(raw).filter((key) => Object.hasOwn(schema, key)) : [],
  )
  const sent = (from: object) => sentLeaves(from, keys)
  const leaves = sent(props)
  if (error instanceof PartPropertyError) {
    const unsafe = leaves.find(({ text }) => unsafeWords(text) !== undefined)
    if (unsafe !== undefined && textLeaves(error.value).some(({ text }) => unsafeWords(text) !== undefined)) {
      const path = pathWords(unsafe.path)
      return new BlockPropertyError(path, `${block}: ${path} ${unsafeWords(unsafe.text)!}`)
    }
    const overflow = overflowOf(error, leaves)
    if (overflow !== undefined) {
      const path = pathWords(overflow.leaf.path)
      const most = measured(overflow, props, sent, retry)
      return new BlockPropertyError(
        path,
        `${block}: ${path} is ${counted(bytesOf(overflow.leaf.text))} bytes, more than the label it goes in holds; keep it to ${counted(most)} bytes or fewer.`,
      )
    }
  }
  const opening = error.message.slice(error.message.indexOf(": ") + 2)
  const named = leaves
    .filter(
      ({ text }) =>
        text.trim() !== "" &&
        ((opening.startsWith(text) && /^[\s,.:;]/u.test(opening.slice(text.length))) ||
          error.message.includes(JSON.stringify(text))),
    )
    .toSorted((left, right) => right.text.length - left.text.length)[0]
  const common =
    named === undefined ? [] : shared(leaves.filter(({ text }) => text === named.text).map(({ path }) => path))
  const field = common.length > 0 ? pathWords(common) : keys.size === 1 ? [...keys][0]! : undefined
  if (field === undefined) return error
  if (!(error instanceof PartPropertyError)) return new BlockPropertyError(field, error.message)
  const part = error.message.slice(0, error.message.indexOf(": "))
  return new BlockPropertyError(field, `${block}: ${field} is refused by the ${part} it fills: ${opening}`)
}
