import { bytesOf, limits } from "@airdesign/doom"

import core from "../../files/variables/core.json" with { type: "json" }
import { type Property, text } from "./block-props.js"

export const codeLineLimit = 99
const tabWidth = core["layout.code.tabColumns"]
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
