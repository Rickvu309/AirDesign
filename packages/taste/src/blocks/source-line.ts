import { text } from "../block-props.js"
import type { Kit } from "../parts/define-part.js"

export const sourceProperty = text(
  "",
  'name the dataset, publication or analysis, or give "" when there is no attribution',
)

export function sourceLine(kit: Kit, source = "") {
  const cited = source.trim().replace(/^source:\s*/iu, "")
  return cited === "" ? [] : [kit.part("source-line", { text: cited })]
}
