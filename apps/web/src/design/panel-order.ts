import type { Product } from "@airdesign/doom"
import type { SectionName } from "./panel"

export type PanelKind = "text" | "shape" | "picture" | "icon" | "connector" | "group" | "frame" | "many"

type PanelSectionName = SectionName | "selectionColors" | "theme" | "background"

type PanelOrder = Readonly<Record<PanelKind | "slide", readonly PanelSectionName[]>>

const panelOrder: PanelOrder = {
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

const videoOrder: PanelOrder = {
  text: ["textFill", "text", "appearance", "alignment"],
  shape: ["fills", "selectionColors", "appearance", "geometry", "border", "alignment"],
  picture: ["pictureFill", "appearance", "border", "alignment"],
  icon: ["pictureFill", "appearance", "alignment"],
  connector: ["border", "text", "appearance", "alignment"],
  group: ["selectionColors", "appearance", "alignment"],
  frame: ["fills", "selectionColors", "appearance", "border", "alignment"],
  many: ["textFill", "fills", "selectionColors", "text", "appearance", "border", "alignment"],
  slide: ["background", "selectionColors", "theme"],
}

export function panelSections(
  kind: PanelKind | "slide",
  selection: readonly PanelKind[] = [],
  product: Product = "deck",
): readonly PanelSectionName[] {
  const order = product === "motion" ? videoOrder : panelOrder
  const offered = selection.map((each) => order[each])
  return order[kind].filter((section) => offered.every((kinds) => kinds.includes(section)))
}
