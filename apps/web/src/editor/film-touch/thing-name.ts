import * as doom from "@airdesign/doom"
import { designCopy } from "@/copy/design-copy"
import { wordOf } from "@/design/layer-kind"

const lettersShown = 32
const kinds = { ...designCopy.panels, ...designCopy.titles }

export function thingName(
  view: doom.Doom,
  id: doom.NodeId,
  words = doom.propOf(view.nodes.get(id), "text")?.chars,
): string {
  const node = view.nodes.get(id)
  const said = [words?.trim().split("\n")[0], doom.propOf(node, "name")]
  const name = said.map((each) => each?.trim()).find((each) => each !== undefined && each !== "")
  if (name === undefined) return kinds[wordOf(view, id)]
  const letters = [...doom.graphemes(name)].map(({ segment }) => segment)
  return letters.length <= lettersShown ? name : `${letters.slice(0, lettersShown).join("").trimEnd()}…`
}
