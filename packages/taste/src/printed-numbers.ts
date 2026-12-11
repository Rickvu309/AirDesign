import { keysOf } from "./tree/index.js"

export type Printed = { readonly lo: number; readonly hi: number; readonly unit: string }

const scales: Readonly<Record<string, number>> = { k: 1e3, K: 1e3, m: 1e6, M: 1e6, bn: 1e9, B: 1e9, T: 1e12 }
const numberShape =
  /(?<sign>[−+-]?)(?<![\d,])(?=(?<digits>\d[\d,]*(?:\.\d+)?))\k<digits>(?<scale>bn|[kKmMBT])?(?![\p{L}\d])/gu

export function printedNumber(chars: string): Printed | undefined {
  const found = [...chars.matchAll(numberShape)]
  if (found.length !== 1) return undefined
  const { sign, digits, scale } = found[0]!.groups as { sign: string; digits: string; scale?: string }
  const plain = digits.replaceAll(",", "")
  const decimals = plain.split(".")[1]?.length ?? 0
  const times = scale === undefined ? 1 : scales[scale]!
  const negative = sign === "−" || sign === "-"
  const middle = Number(plain) * (negative ? -1 : 1)
  const half = (0.5 * times) / 10 ** decimals
  const unit = `${scale ?? ""}:${String(decimals)}${chars.includes("%") ? "%" : ""}`
  return { lo: middle * times - half, hi: middle * times + half, unit }
}

type Datum = { readonly label: readonly string[]; readonly value: number }

const isRow = (item: unknown): item is readonly [string, number | null] =>
  Array.isArray(item) &&
  item.length === 2 &&
  typeof item[0] === "string" &&
  (typeof item[1] === "number" || item[1] === null)

const isSeries = (item: unknown): item is readonly [string, readonly (number | null)[]] =>
  Array.isArray(item) &&
  item.length === 2 &&
  typeof item[0] === "string" &&
  Array.isArray(item[1]) &&
  item[1].every((value) => typeof value === "number" || value === null)

const isNames = (value: unknown): value is readonly string[] =>
  Array.isArray(value) && value.length > 0 && value.every((item) => typeof item === "string")

type Texts = ReadonlyMap<string, readonly string[]>

const formats: Readonly<Record<string, "share of its whole">> = { "100%": "share of its whole" }

export function dataOf(props: Readonly<Record<string, unknown>>): readonly Datum[] {
  const lists = Object.values(props).filter(isNames)
  const shares = formats[String(props.variant)] === "share of its whole"
  return Object.values(props).flatMap((value): readonly Datum[] => {
    if (!Array.isArray(value) || value.length === 0) return []
    if (value.every(isRow)) {
      const keys = keysOf(value.map(([name]) => name))
      return value.flatMap(([, number], at) =>
        number === null ? [] : [{ label: [`Value: ${keys[at]!}`], value: number }],
      )
    }
    if (!value.every(isSeries)) return []
    const series = keysOf(value.map(([name]) => name))
    return lists
      .filter((names) => value.every(([, numbers]) => numbers.length === names.length))
      .flatMap((names) => {
        const across = keysOf(names)
        const whole = names.map((_, at) => value.reduce((sum, [, numbers]) => sum + Math.max(0, numbers[at] ?? 0), 0))
        return value.flatMap(([, numbers], row) =>
          numbers.flatMap((number, at) =>
            number === null
              ? []
              : [
                  {
                    label: [
                      `Value: ${series[row]!} in ${across[at]!}`,
                      `Value: ${across[at]!} in ${series[row]!}`,
                      `Point value: ${series[row]!} ${String(at + 1)}`,
                    ],
                    value: shares ? (100 * number) / whole[at]! : number,
                  },
                ],
          ),
        )
      })
  })
}

const withoutSuffix = (chars: string, suffix: unknown) =>
  typeof suffix === "string" && suffix !== "" && chars.endsWith(suffix) ? chars.slice(0, -suffix.length) : chars

export function numbersApart(props: Readonly<Record<string, unknown>>, texts: Texts): readonly string[] {
  return dataOf(props).flatMap(({ label, value }) => {
    const chars = label.flatMap((name) => texts.get(name) ?? [])
    if (chars.length !== 1) return []
    const printed = printedNumber(withoutSuffix(chars[0]!, props.suffix))
    if (printed === undefined) return []
    const slack = 1e-9 * Math.max(1, Math.abs(value))
    return value >= printed.lo - slack && value <= printed.hi + slack
      ? []
      : [`${label[0]!} prints "${chars[0]!}" for ${String(value)}`]
  })
}

export function totalsApart(texts: Texts, segments: (whole: string) => number): readonly string[] {
  return [...texts].flatMap(([name, [total]]) => {
    if (!name.startsWith("Total: ") || total === undefined) return []
    const whole = name.slice("Total: ".length)
    const parts = [...texts]
      .filter(([part, chars]) => part.startsWith("Value: ") && part.endsWith(` in ${whole}`) && chars.length === 1)
      .map(([, [chars]]) => chars!)
    const read = [total, ...parts].map(printedNumber)
    if (parts.length < 2 || parts.length !== segments(whole) || read.some((printed) => printed === undefined)) return []
    const [sum, ...each] = read as NonNullable<(typeof read)[number]>[]
    const lo = each.reduce((at, printed) => at + printed.lo, 0)
    const hi = each.reduce((at, printed) => at + printed.hi, 0)
    const units = new Set(read.map((printed) => printed!.unit))
    return units.size === 1 && sum!.lo <= hi + 1e-9 && sum!.hi >= lo - 1e-9
      ? []
      : [`${name} prints "${total}" over ${parts.map((part) => `"${part}"`).join(" + ")}`]
  })
}
