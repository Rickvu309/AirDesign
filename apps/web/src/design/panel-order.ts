import type { SectionName } from "./panel"

export type PanelKind = "text" | "shape" | "picture" | "icon" | "connector" | "group" | "frame" | "many"

type PanelSectionName = SectionName | "selectionColors" | "theme" | "background"

export const panelOrder: Readonly<Record<PanelKind | "slide", readonly PanelSectionName[]>> = {
  text: ["alignment", "appearance", "text", "link", "textFill"],
  shape: ["alignment", "appearance", "fills", "border", "selectionColors", "geometry"],
  picture: ["alignment", "appearance", "pictureFill", "border"],
  icon: ["alignment", "appearance", "pictureFill"],
  connector: ["alignment", "appearance", "text", "border"],
  group: ["alignment", "appearance", "selectionColors"],
  frame: ["alignment", "appearance", "fills", "border", "selectionColors"],
  many: ["alignment", "appearance", "text", "textFill", "fills", "link", "border", "selectionColors"],
  slide: ["theme", "background", "selectionColors"],
}

export function panelSections(
  kind: PanelKind | "slide",
  selection: readonly PanelKind[] = [],
): readonly PanelSectionName[] {
  const offered = selection.map((each) => panelOrder[each])
  return panelOrder[kind].filter((section) => offered.every((kinds) => kinds.includes(section)))
}
