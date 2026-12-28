import * as doom from "@airdesign/doom"
import { designCopy } from "@/copy/design-copy"
import { wordOf } from "@/design/layer-kind"
import { plainName } from "@/film-read/plain-name"

const lettersShown = 32
const kinds = { ...designCopy.panels, ...designCopy.titles }

export function thingName(
  view: doom.Doom,
  id: doom.NodeId,
  words = doom.propOf(view.nodes.get(id), "text")?.chars,
): string {
  const node = view.nodes.get(id)
  const said = words?.replace(/\s+/gu, " ").trim()
  const name = said === undefined || said === "" ? plainName(doom.propOf(node, "name")) : said
  if (name === undefined) return kinds[wordOf(view, id)]
  const letters = [...doom.graphemes(name)].map(({ segment }) => segment)
  return letters.length <= lettersShown ? name : `${letters.slice(0, lettersShown).join("").trimEnd()}…`
}
