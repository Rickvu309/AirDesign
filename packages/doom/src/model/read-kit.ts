import { bytesOf } from "./limits.js"
import type { Expectation } from "./refusal.js"

export type Reader<T> = (raw: unknown) => T
export type FieldFault = "missing" | "unknown" | "form" | "needs"

export class Reject {
  readonly kind: "shape" | "limit"
  field: string | undefined
  fault: FieldFault | undefined
  expect: Expectation | undefined
  constructor(kind: "shape" | "limit", field?: string, fault?: FieldFault, expect?: Expectation) {
    this.kind = kind
    this.field = field
    this.fault = fault
    this.expect = expect
  }
}

export const reject = (kind: "shape" | "limit" = "shape", expect?: Expectation): never => {
  throw new Reject(kind, undefined, expect === undefined || kind === "limit" ? undefined : "form", expect)
}

const wrong = (expect: Expectation): never => {
  throw new Reject("shape", undefined, "form", expect)
}

export function rejected(thrown: unknown): "shape" | "limit" {
  if (!(thrown instanceof Reject)) throw thrown
  return thrown.kind
}

export function detailOf(thrown: unknown): {
  readonly refused: "shape" | "limit"
  readonly field?: string
  readonly fault?: FieldFault
  readonly expect?: Expectation
} {
  if (!(thrown instanceof Reject)) throw thrown
  return {
    refused: thrown.kind,
    ...(thrown.field === undefined ? {} : { field: thrown.field }),
    ...(thrown.fault === undefined ? {} : { fault: thrown.fault }),
    ...(thrown.expect === undefined ? {} : { expect: thrown.expect }),
  }
}

export function formed<T>(read: (raw: unknown) => T | undefined, expect: Expectation): Reader<T> {
  const reader: Reader<T> = (raw) => {
    const value = read(raw)
    if (value === undefined) throw new Reject("shape", undefined, "form", expect)
    return value
  }
  rememberExpectation(reader, expect)
  return reader
}

export function accepting<T>(expect: Expectation, read: Reader<T>): Reader<T> {
  const reader: Reader<T> = (raw) => {
    try {
      return read(raw)
    } catch (thrown) {
      if (thrown instanceof Reject && thrown.field === undefined) {
        thrown.fault = "form"
        thrown.expect = expect
      }
      throw thrown
    }
  }
  rememberExpectation(reader, expect)
  return describe(reader, () => shapeOf(read))
}

export function colorMatching(pattern: Pick<RegExp, "test">, max: number, expect: Expectation): Reader<string> {
  const hex = /^#[0-9a-fA-F]{6}$/
  const read: Reader<string> = (raw) => {
    if (typeof raw === "string" && hex.test(raw)) return raw.toLowerCase()
    if (typeof raw === "string" && raw.length <= max && pattern.test(raw)) return raw
    return wrong(expect)
  }
  rememberExpectation(read, expect)
  return read
}

export function mismatch(field: string, expect: Expectation): never {
  throw new Reject("shape", field, "form", expect)
}

export function wrongForm(expect: Expectation): never {
  return wrong(expect)
}

const held = new WeakMap<Reader<unknown>, Expectation>()
const genericExpectation = new Set(["object", "list"])
const requiredOf = new WeakMap<Reader<unknown>, readonly string[]>()

export type ReadShape = string | number | boolean | readonly ReadShape[] | { readonly [key: string]: ReadShape }

const shapes = new WeakMap<Reader<unknown>, () => ReadShape>()

export function describe<R extends Reader<unknown>>(read: R, shape: () => ReadShape): R {
  shapes.set(read, shape)
  return read
}

export function shapeOf(read: Reader<unknown>): ReadShape {
  const made = shapes.get(read)
  if (made !== undefined) return made()
  return (held.get(read) as ReadShape | undefined) ?? "custom"
}

export function shaped<T>(read: Reader<T>, as: Reader<unknown>): Reader<T> {
  return describe(read, () => shapeOf(as))
}

export function rememberExpectation(read: Reader<unknown>, expect: Expectation): void {
  held.set(read, expect)
}

export function expectationOf(read: Reader<unknown>): Expectation | undefined {
  return held.get(read)
}

export function explain(thrown: unknown, expect: Expectation | undefined): void {
  if (!(thrown instanceof Reject) || thrown.kind !== "shape") return
  if (thrown.fault === undefined) thrown.fault = "form"
  if (
    expect !== undefined &&
    thrown.field === undefined &&
    (thrown.expect === undefined || genericExpectation.has(thrown.expect.code))
  )
    thrown.expect = expect
}

function annotateField(field: string, thrown: unknown): void {
  if (thrown instanceof Reject) {
    const suffix = thrown.field
    thrown.field = suffix === undefined ? field : suffix.startsWith("[") ? `${field}${suffix}` : `${field}.${suffix}`
    if (thrown.fault === undefined && thrown.kind === "shape") thrown.fault = "form"
  }
}

export function naming<T>(field: string, read: () => T): T {
  try {
    return read()
  } catch (thrown) {
    annotateField(field, thrown)
    throw thrown
  }
}

const recordOf = (raw: unknown): Record<string, unknown> | undefined =>
  typeof raw === "object" && raw !== null && !Array.isArray(raw) ? (raw as Record<string, unknown>) : undefined

const plain = (raw: unknown): Record<string, unknown> => {
  const found = recordOf(raw)
  if (found === undefined) throw new Reject("shape", undefined, "form", { code: "object" })
  return found
}

export const boolean: Reader<boolean> = (raw) => (typeof raw === "boolean" ? raw : wrong({ code: "boolean" }))
rememberExpectation(boolean, { code: "boolean" })

const asJsonStores = (value: number) => (Object.is(value, -0) ? 0 : value)

export const finite = (min: number, max: number): Reader<number> => {
  const expect: Expectation = { code: "number-range", min, max }
  const read: Reader<number> = (raw) =>
    typeof raw === "number" && Number.isFinite(raw) && raw >= min && raw <= max ? asJsonStores(raw) : wrong(expect)
  rememberExpectation(read, expect)
  return read
}

export const integer = (min: number, max: number): Reader<number> => {
  const expect: Expectation = { code: "integer-range", min, max }
  const read: Reader<number> = (raw) =>
    typeof raw === "number" && Number.isInteger(raw) && raw >= min && raw <= max ? asJsonStores(raw) : wrong(expect)
  rememberExpectation(read, expect)
  return read
}

export const unsafe =
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/

export const words = (maxBytes: number, minLength = 0): Reader<string> => {
  const empty: Expectation = minLength > 0 ? { code: "nonempty-string" } : { code: "string" }
  const read: Reader<string> = (raw) => {
    if (typeof raw !== "string" || raw.length < minLength) return wrong(empty)
    if (unsafe.test(raw)) return wrong({ code: "safe-string" })
    return raw.length * 3 > maxBytes && bytesOf(raw) > maxBytes ? reject("limit") : raw
  }
  rememberExpectation(read, empty)
  return describe(read, () => ({ string: maxBytes, min: minLength }))
}

type Json = null | boolean | number | string | readonly Json[] | JsonObject
export type JsonObject = { readonly [key: string]: Json }

const jsonDepth = 16

function readJson(raw: unknown, depth: number): Json {
  if (depth > jsonDepth) return reject("limit")
  if (raw === null || typeof raw === "boolean") return raw
  if (typeof raw === "number") return Number.isFinite(raw) ? asJsonStores(raw) : reject()
  if (typeof raw === "string") return unsafe.test(raw) ? wrong({ code: "safe-string" }) : raw
  if (Array.isArray(raw)) return raw.map((each, at) => naming(String(at), () => readJson(each, depth + 1)))
  return Object.fromEntries(
    Object.entries(plain(raw)).map(([key, each]) => [key, naming(key, () => readJson(each, depth + 1))]),
  )
}

export const jsonObject: Reader<JsonObject> = describe(
  (raw) => readJson(plain(raw), 0) as JsonObject,
  () => ({ json: jsonDepth }),
)

export const matching = (pattern: RegExp, maxLength: number, expect?: Expectation): Reader<string> => {
  const read: Reader<string> = (raw) =>
    typeof raw === "string" && raw.length <= maxLength && pattern.test(raw)
      ? raw
      : expect === undefined
        ? reject()
        : wrong(expect)
  if (expect !== undefined) rememberExpectation(read, expect)
  return describe(read, () => ({ matching: pattern.source, max: maxLength }))
}

export const literal = <const V extends string>(values: readonly V[]): Reader<V> => {
  const expect: Expectation = { code: "one-of", options: values }
  const read: Reader<V> = (raw) =>
    typeof raw === "string" && (values as readonly string[]).includes(raw) ? (raw as V) : wrong(expect)
  rememberExpectation(read, expect)
  return read
}

export const list = <T>(item: Reader<T>, max: number, min = 0): Reader<readonly T[]> => {
  const expect: Expectation = { code: "list-min", min }
  const read: Reader<readonly T[]> = (raw) => {
    if (!Array.isArray(raw)) return wrong({ code: "list" })
    if (raw.length < min) return wrong(min === 0 ? { code: "list" } : expect)
    if (raw.length > max) return reject("limit")
    return raw.map((value, index) => {
      try {
        return item(value)
      } catch (thrown) {
        annotateField(String(index), thrown)
        throw thrown
      }
    })
  }
  rememberExpectation(read, min === 0 ? { code: "list" } : expect)
  return describe(read, () => ({ list: shapeOf(item), max, min }))
}

export const pair = <T>(item: Reader<T>): Reader<readonly [T, T]> => {
  const read: Reader<readonly [T, T]> = (raw) => {
    if (!Array.isArray(raw) || raw.length !== 2) return wrong({ code: "pair" })
    return [naming("0", () => item(raw[0])), naming("1", () => item(raw[1]))]
  }
  rememberExpectation(read, { code: "pair" })
  return describe(read, () => ({ pair: shapeOf(item) }))
}

export const quad = <T>(item: Reader<T>): Reader<readonly [T, T, T, T]> => {
  const read: Reader<readonly [T, T, T, T]> = (raw) => {
    if (!Array.isArray(raw) || raw.length !== 4) return wrong({ code: "quad" })
    return [
      naming("0", () => item(raw[0])),
      naming("1", () => item(raw[1])),
      naming("2", () => item(raw[2])),
      naming("3", () => item(raw[3])),
    ]
  }
  rememberExpectation(read, { code: "quad" })
  return describe(read, () => ({ quad: shapeOf(item) }))
}

function branchScore(raw: Record<string, unknown>, reader: Reader<unknown>, thrown: Reject): number {
  const keys = requiredOf.get(reader)
  const present = keys !== undefined && keys.some((key) => Object.hasOwn(raw, key))
  const nested = thrown.field !== undefined && thrown.field.includes(".")
  const head = thrown.field?.split(".")[0]
  const valued = thrown.fault !== "unknown" && head !== undefined && Object.hasOwn(raw, head)
  if (!present && !nested && !valued) return 0
  const depth = thrown.field === undefined ? 1 : thrown.field.split(".").length
  return depth + (nested ? 20 : 0) + (valued ? 10 : 0) + (present ? 5 : 0)
}

export function oneOf<T>(...readers: readonly Reader<T>[]): Reader<T> {
  function read(raw: unknown): T {
    let kind: "shape" | "limit" = "shape"
    let best: { score: number; thrown: Reject } | undefined
    for (const reader of readers) {
      try {
        return reader(raw)
      } catch (thrown) {
        if (!(thrown instanceof Reject)) throw thrown
        if (thrown.kind === "limit") kind = "limit"
        const found = recordOf(raw)
        if (found === undefined) continue
        const score = branchScore(found, reader, thrown)
        if (best === undefined || score > best.score) best = { score, thrown }
      }
    }
    if (best !== undefined && best.score > 0) throw best.thrown
    const expect = expectationOf(read)
    if (expect !== undefined && kind === "shape") throw new Reject("shape", undefined, "form", expect)
    return reject(kind)
  }
  return describe(read, () => ({ oneOf: readers.map(shapeOf) }))
}

export function union<T>(expect: Expectation, readers: readonly Reader<T>[]): Reader<T> {
  const read = oneOf(...readers)
  rememberExpectation(read, expect)
  return read
}

type Shape = Readonly<Record<string, Reader<unknown>>>
type Required<R extends Shape> = { readonly [K in keyof R]: ReturnType<R[K]> }
type Optional<O extends Shape> = { readonly [K in keyof O]?: ReturnType<O[K]> }

export function object<R extends Shape, O extends Shape = Record<never, never>>(
  required: R,
  optional?: O,
): Reader<Required<R> & Optional<O>> {
  const requiredKeys = Object.keys(required)
  const keys = [...requiredKeys, ...Object.keys(optional ?? {})]
  const readers = [...Object.values(required), ...Object.values(optional ?? {})]
  const needed = requiredKeys.length
  const allowed = new Set(keys)
  const accepted: Expectation = { code: "one-of", options: [...allowed] }
  const read = (raw: unknown) => {
    const found = plain(raw)
    const given = Object.keys(found)
    for (const key of given) if (!allowed.has(key)) throw new Reject("shape", key, "unknown", accepted)
    let left = given.length
    const built: Record<string, unknown> = {}
    for (let at = 0; at < keys.length && (left > 0 || at < needed); at += 1) {
      const key = keys[at]!
      const value = found[key]
      if (value === undefined && !Object.hasOwn(found, key)) {
        if (at < needed) throw new Reject("shape", key, "missing", expectationOf(readers[at]!))
        continue
      }
      left -= 1
      try {
        built[key] = readers[at]!(value)
      } catch (thrown) {
        annotateField(key, thrown)
        throw thrown
      }
    }
    return built as Required<R> & Optional<O>
  }
  requiredOf.set(read, requiredKeys)
  return describe(read, () => ({
    object: Object.fromEntries(keys.map((key, at) => [at < needed ? key : `${key}?`, shapeOf(readers[at]!)])),
  }))
}

export function refined<T>(
  read: Reader<T>,
  holds: (value: T) => boolean,
  field: string,
  expect: Expectation,
): Reader<T> {
  const checked: Reader<T> = (raw) => {
    const value = read(raw)
    return holds(value) ? value : mismatch(field, expect)
  }
  const keys = requiredOf.get(read)
  if (keys !== undefined) requiredOf.set(checked, keys)
  return shaped(checked, read)
}

export const record = <T>(item: Reader<T>, max: number): Reader<Readonly<Record<string, T>>> =>
  describe(
    (raw: unknown): Readonly<Record<string, T>> => {
      const found = plain(raw)
      const keys = Object.keys(found)
      if (keys.length > max) return reject("limit")
      return Object.fromEntries(keys.map((key) => [key, naming(key, () => item(found[key]))]))
    },
    () => ({ record: shapeOf(item), max }),
  )

export const keyed = <const K extends string, T>(keys: readonly K[], item: Reader<T>): Reader<Readonly<Record<K, T>>> =>
  describe(
    (raw: unknown): Readonly<Record<K, T>> => {
      const found = plain(raw)
      if (Object.keys(found).length !== keys.length) reject()
      const read: Partial<Record<K, T>> = {}
      for (const key of keys) {
        if (!Object.hasOwn(found, key)) reject()
        read[key] = item(found[key])
      }
      return read as Readonly<Record<K, T>>
    },
    () => ({ keyed: [...keys], item: shapeOf(item) }),
  )

type Variants<Tag extends string> = Readonly<Record<string, Reader<object>>> & { readonly [K in Tag]?: never }

export function variant<const Tag extends string, V extends Variants<Tag>>(
  tag: Tag,
  variants: V,
): Reader<{ [N in keyof V & string]: { readonly [T in Tag]: N } & ReturnType<V[N]> }[keyof V & string]> {
  const accepted: Expectation = { code: "one-of", options: Object.keys(variants) }
  const read = (raw: unknown) => {
    const found = recordOf(raw)
    if (found === undefined) throw new Reject("shape", tag, "form", { code: "object" })
    const name = found[tag]
    if (name === undefined) throw new Reject("shape", tag, "missing", accepted)
    if (typeof name !== "string") throw new Reject("shape", tag, "form", accepted)
    if (!Object.hasOwn(variants, name)) throw new Reject("shape", tag, "unknown", accepted)
    const { [tag]: _tag, ...rest } = found
    return { [tag]: name, ...variants[name]!(rest) } as never
  }
  return describe(read, () => ({
    variant: tag,
    of: Object.fromEntries(Object.entries(variants).map(([name, each]) => [name, shapeOf(each)])),
  }))
}
