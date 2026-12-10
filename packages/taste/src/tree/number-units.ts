const number = String.raw`[+−-]?\p{Nd}+(?:[.,]\p{Nd}+)*`
const gap = String.raw`[ \u00a0\u202f]?`
const units = [
  "[%‰]|°[CF]?|percent",
  "kWh|[kMG]?W|[mMk]?V|[kM]?A|[kMG]?Hz",
  "km/h|m/s|m[²³]?|[kcmµμ]m[²³]?|[kmµμ]?g|mL|L|lbs?|oz|ft|mi|inches|feet|yards?|miles?",
  "ms|s|secs?|mins?|h|hrs?|seconds?|minutes?|hours?|days?|weeks?|months?|years?",
  "grams?|liters?|litres?|tonnes?|tons?|bytes?|[kKMGT]i?B",
  "[kKMBT]|pts?|points?|pp|bps|rpm|mph",
].join("|")
const currencies = String.raw`\p{Sc}|USD|EUR|GBP|CAD|AUD|JPY|CHF|CNY|INR`
const unitPair = new RegExp(
  String.raw`(?<![\p{L}\p{N}])(${number})(${gap})(?:${units})(?![\p{L}\p{M}\p{N}]|[-‐]\p{L})`,
  "uy",
)
const currencyPairs = new RegExp(String.raw`(?<![\p{L}\p{N}])(?:(${currencies}))(${gap})${number}`, "gu")
const numberStart = /(?<![\p{L}\p{N}])[+−-]?\p{Nd}/gu
const wholeNumber = new RegExp(number, "uy")

function* unitPairs(chars: string) {
  numberStart.lastIndex = 0
  for (let start = numberStart.exec(chars); start !== null; start = numberStart.exec(chars)) {
    unitPair.lastIndex = start.index
    const found = unitPair.exec(chars)
    if (found !== null) yield found
    wholeNumber.lastIndex = start.index
    wholeNumber.test(chars)
    numberStart.lastIndex = found === null ? wholeNumber.lastIndex : start.index + found[0].length
  }
}

export function* numberUnitPairs(chars: string) {
  for (const match of [...unitPairs(chars), ...chars.matchAll(currencyPairs)]) {
    const [text, before, space] = match
    if (before === undefined || space === undefined) continue
    const from = match.index + before.length
    yield { text, from, to: from + space.length }
  }
}

export function joinNumberUnits(chars: string): string {
  let joined = chars
  for (const { from, to } of numberUnitPairs(chars)) {
    if (chars.slice(from, to) === " ") joined = `${joined.slice(0, from)}\u00a0${joined.slice(to)}`
  }
  return joined
}
