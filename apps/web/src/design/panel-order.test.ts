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

it("puts colour first in a video, and leaves out the link nobody can press there", () => {
  const kinds = ["text", "shape", "picture", "icon", "group", "frame", "many"] as const
  const colours = ["textFill", "fills", "pictureFill", "selectionColors"]
  for (const kind of kinds) {
    const [first, ...rest] = panelSections(kind, [], "motion")
    expect(colours).toContain(first)
    expect(rest.at(-1)).toBe("alignment")
    expect(rest).not.toContain("link")
    expect([first, ...rest, "link"]).toEqual(expect.arrayContaining([...panelSections(kind)]))
  }
  expect(panelSections("connector", [], "motion")[0]).toBe("border")
  expect(panelSections("slide", [], "motion")).toEqual(["background", "selectionColors", "theme"])
})
