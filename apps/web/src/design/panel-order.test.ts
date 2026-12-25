import { expect, it } from "vitest"
import { panelSections } from "./panel-order"

it("orders each kind's sections", () => {
  expect(panelSections("text")).toEqual(["alignment", "appearance", "text", "link", "textFill"])
  expect(panelSections("shape")).toEqual(["alignment", "appearance", "fills", "border", "selectionColors", "geometry"])
  expect(panelSections("picture")).toEqual(["alignment", "appearance", "pictureFill", "border"])
  expect(panelSections("connector")).toEqual(["alignment", "appearance", "text", "border"])
  expect(panelSections("many")).toEqual([
    "alignment",
    "appearance",
    "text",
    "textFill",
    "fills",
    "link",
    "border",
    "selectionColors",
  ])
  expect(panelSections("slide")).toEqual(["theme", "background", "selectionColors"])
})
