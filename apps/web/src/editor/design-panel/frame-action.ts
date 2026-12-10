import * as doom from "@airdesign/doom"

export type FrameAction = "detach" | "unframe"

export function frameAction(node: doom.Node | undefined): FrameAction | null {
  if (doom.propOf(node, "origin") !== undefined) return "detach"
  const layout = doom.propOf(node, "layout")
  return layout !== undefined && layout.mode !== "none" ? "unframe" : null
}
