import { text } from "../../tree/index.js"
import type { Place } from "../../tree/index.js"
import type { Kit } from "../../parts/index.js"

export const sourceProperty = text(
  "",
  'name the dataset, publication or analysis, or give "" when there is no attribution',
)

export function sourceLine(
  kit: Kit,
  source = "",
  place?: Place,
  treatment: { readonly name?: string; readonly breaks?: "preserve"; readonly textSize?: "caption" } = {},
) {
  const cited = source.trim().replace(/^sources?:\s*/iu, "")
  return cited === "" ? [] : [kit.part("source-line", { text: cited, ...treatment }, place)]
}
