import { describe, expect, it } from "vitest"
import { templateCopy } from "@/copy/template-copy"
import {
  authorName,
  avatarTone,
  categoriesIn,
  listedOf,
  templateMarker,
  templatesMatching,
  type TemplateSummary,
} from "@/templates/listed-template"

const summary = (fields: Partial<TemplateSummary> = {}): TemplateSummary => ({
  template: "t1",
  name: "Board review",
  description: "Quarterly numbers",
  tags: ["Board review"],
  visibility: "community",
  author: { name: "Ada Lovelace", handle: "ada-lovelace" },
  slideCount: 4,
  slideOutline: [],
  themeSummary: {},
  useCount: 3,
  publishedAt: null,
  publishedRev: 2,
  mine: false,
  ...fields,
})

describe("a listed template", () => {
  it("opens the preview from Explore and the owner's own deck from Your templates", () => {
    const mine = summary({ mine: true, deck: "source-deck" as never, rev: 5 })
    expect(listedOf(mine, "explore").href).toBe("/t/t1")
    expect(listedOf(mine, "mine").href).toBe("/s/source-deck")
    expect(listedOf(summary(), "mine").href).toBe("/t/t1")
  })

  it("names an author with no name by their handle, never a blank", () => {
    expect(authorName({ name: "  ", handle: "creator-a1b2c3" })).toBe("@creator-a1b2c3")
    expect(authorName({ name: "Ada", handle: "ada" })).toBe("Ada")
  })

  it("gives the same author the same avatar tone every time", () => {
    expect(avatarTone("ada-lovelace")).toBe(avatarTone("ada-lovelace"))
  })
})

describe("finding templates", () => {
  const board = listedOf(summary(), "explore")
  const sales = listedOf(summary({ template: "t2", name: "Pipeline", tags: ["sales"], description: "" }), "explore")

  it("offers only the categories some template carries, after All", () => {
    expect(categoriesIn([board, sales])).toEqual([templateCopy.allCategories, "Board review", "Sales"])
    expect(categoriesIn([])).toEqual([templateCopy.allCategories])
    expect(categoriesIn([board], "Sales")).toEqual([templateCopy.allCategories, "Board review", "Sales"])
  })

  it("filters by category and by words in the name, description, author or tags", () => {
    expect(templatesMatching([board, sales], "Sales", "").map((each) => each.id)).toEqual(["t2"])
    expect(templatesMatching([board, sales], templateCopy.allCategories, "quarterly").map((each) => each.id)).toEqual([
      "t1",
    ])
    expect(templatesMatching([board, sales], templateCopy.allCategories, "lovelace")).toHaveLength(2)
    expect(templatesMatching([board, sales], "Sales", "board")).toEqual([])
  })
})

describe("saying what a template makes", () => {
  it("marks every template once a list holds something other than decks", () => {
    expect((["deck", "page"] as const).map(templateMarker(["deck", "page"]))).toEqual(["deck", "page"])
    expect(templateMarker(["page"])("page")).toBe("page")
  })

  it("marks nothing in a list of only decks", () => {
    expect(templateMarker(["deck"])("deck")).toBeUndefined()
    expect(templateMarker([])("deck")).toBeUndefined()
  })
})
