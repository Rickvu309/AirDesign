import { blocks, guide } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { carriedInstructions } from "./instructions.js"
import { readSkillTool } from "./skill-tools.js"

const named = (markdown: string) => [...markdown.matchAll(/`([a-z0-9-]+)`/g)].map(([, name]) => name)

describe("the diagram guide", () => {
  it("is named in the first answer an outside agent reads, inside an ordinary deck request", () => {
    const first = readSkillTool({ name: "air-mode" }, true).fields as { text: string }
    expect(named(first.text)).toContain("diagram")
    expect(readSkillTool({ name: "diagram" }, true).fields).toMatchObject({
      ok: true,
      text: guide("diagram")!.markdown,
    })
  })

  it("is named in what Aira carries from the start, and opens for her", () => {
    expect(named(carriedInstructions())).toContain("diagram")
    expect(readSkillTool({ name: "diagram" }, false).fields).toMatchObject({
      ok: true,
      text: guide("diagram")!.markdown,
    })
  })

  it.each(["add-exhibit", "compose"])("is named in %s", (name) => {
    expect(named(guide(name)!.markdown)).toContain("diagram")
  })

  it("has a description that holds the words people ask with", () => {
    const { description } = guide("diagram")!
    for (const word of [
      "architecture",
      "sequence",
      "data flow",
      "entity relationship",
      "network",
      "state",
      "user journey",
      "user flow",
    ])
      expect(description).toContain(word)
  })

  it("tells the agent to mark made-up values as an example and names no ready-made block", () => {
    const { markdown } = guide("diagram")!
    expect(markdown).toContain('write "Example" beside them')
    const names = new Set(named(markdown))
    expect(blocks().filter((block) => names.has(block.name))).toEqual([])
  })
})
