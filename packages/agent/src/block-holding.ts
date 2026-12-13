import * as doom from "@airdesign/doom"

export function blockHolding(view: doom.Doom, node: doom.Node): doom.Node | undefined {
  for (let at: doom.Node | undefined = node; at !== undefined;) {
    if (doom.propOf(at, "origin") !== undefined) return at
    const up: doom.NodeId | undefined = doom.parentOf(at)?.id
    at = up === undefined ? undefined : view.nodes.get(up)
  }
  return undefined
}
