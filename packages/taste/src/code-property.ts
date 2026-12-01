import { bytesOf, limits } from "@airdesign/doom"

import { type Property, text } from "./block-props.js"

export const codeLineLimit = 99
const tabWidth = 4
const linesOf = (code: string) => code.split(/\r\n?|\n/u)

export function codeLines(code: string): readonly string[] {
  return linesOf(code).map((line) =>
    line.split("\t").reduce((left, right) => left + " ".repeat(tabWidth - ([...left].length % tabWidth)) + right),
  )
}

export function codeExcerpt(fallback: string): Property<string> {
  const source = text(fallback)
  return {
    type: `nonempty literal code of at most ${String(codeLineLimit)} lines, with tabs at four-column stops`,
    default: fallback,
    accepts: (value): value is string =>
      source.accepts(value) &&
      value.trim() !== "" &&
      linesOf(value).length <= codeLineLimit &&
      codeLines(value).every((line) => bytesOf(line) <= limits.valueBytes),
  }
}
