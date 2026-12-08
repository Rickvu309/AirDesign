import { fixedFacts } from "./fixed-facts.js"

export function decimalPlaces(value: number): number {
  const exact = String(Number(Math.abs(value).toPrecision(fixedFacts.decimalSignificantDigits)))
  const [mantissa = "", exponent = "0"] = exact.split("e")
  return Math.max(0, (mantissa.split(".")[1]?.length ?? 0) - Number(exponent))
}
