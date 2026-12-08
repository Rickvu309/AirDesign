import { text } from "../../block-props.js"
import type { Place } from "../../block-tree.js"
import type { Kit } from "../../parts/define-part.js"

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
