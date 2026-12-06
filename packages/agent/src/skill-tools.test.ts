import { guide, guides, style, styles, styleText } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import { getStyleTool, readSkillTool } from "./skill-tools.js"
import { memoryDecks, started } from "./testing/memory-decks.js"

function sessionFor(): Session {
  let minted = 0
  return { agent: "aira", mint: () => `minted${String((minted += 1))}` }
}

describe("airdesign_read_skill and airdesign_get_style", () => {
  it("lists air-mode and the playbooks with no name, and opens every guide by name", async () => {
    const session = sessionFor()
    const host = memoryDecks(started)
    const indexResult = await callTool("airdesign_read_skill", {}, session, host)
    expect(indexResult.ok).toBe(true)

    const index = indexResult.fields as {
      ok: boolean
      skills: { name: string; when: string }[]
      text: string
      note: string
    }
    expect(index.ok).toBe(true)
    expect(index.skills.length).toBeGreaterThan(0)
    expect(index.skills.map((skill) => skill.name)).toEqual(
      guides()
        .filter((each) => each.folder === "air-mode" || each.folder === "playbooks")
        .map((each) => each.name),
    )
    expect(index.skills.map((skill) => skill.name)).not.toContain("execute")
    expect(index.text).toContain("Start with `air-mode`")
    for (const each of guides()) {
      const read = await callTool("airdesign_read_skill", { name: each.name }, session, host)
      expect(read.ok, each.name).toBe(true)
    }
    expect(index.note).toContain("airdesign_read_skill")

    for (const entry of index.skills) {
      expect(entry.when.trim().length).toBeGreaterThan(0)
      const opened = await callTool("airdesign_read_skill", { name: entry.name }, session, host)
      expect(opened.ok).toBe(true)
      const skill = opened.fields as { ok: boolean; name: string; text: string; note: string }
      expect(skill.ok).toBe(true)
      expect(skill.name).toBe(entry.name)
      expect(skill.text.trim().length).toBeGreaterThan(0)
    }

    const executeSkill = (await callTool("airdesign_read_skill", { name: "execute" }, session, host)).fields as {
      text: string
    }
    expect(executeSkill.text).toContain("airdesign_execute")
    for (const verb of [
      "insert",
      "update",
      "replace",
      "copy",
      "move",
      "remove",
      "group",
      "ungroup",
      "variables",
      "get",
      "screenshot",
      "print",
    ])
      expect(executeSkill.text).toContain(`\`${verb}(`)
  })

  it("refuses unknown skill names, traversal paths and malformed input with structuredContent", async () => {
    const session = sessionFor()
    const host = memoryDecks(started)
    const missing = await callTool("airdesign_read_skill", { name: "does-not-exist" }, session, host)
    expect(missing.ok).toBe(false)
    expect(missing.fields).toMatchObject({
      ok: false,
      refusal: "field",
      field: "name",
      available: guides().map((entry) => entry.name),
    })

    const traversal = await callTool("airdesign_read_skill", { name: "../package.json" }, session, host)
    expect(traversal.ok).toBe(false)
    expect(traversal.fields).toMatchObject({ ok: false, refusal: "field" })

    const extra = await callTool("airdesign_read_skill", { extra: "nope" }, session, host)
    expect(extra.ok).toBe(false)
    expect(extra.fields).toMatchObject({ ok: false, refusal: "field", field: "extra", fault: "unknown" })

    const wrongType = await callTool("airdesign_read_skill", { name: 42 }, session, host)
    expect(wrongType.ok).toBe(false)
    expect(wrongType.fields).toMatchObject({ ok: false, refusal: "field", field: "name", fault: "form" })
  })

  it("finds comparison blocks with filled examples through the existing kit guide path", async () => {
    const session = sessionFor()
    const host = memoryDecks(started)
    const map = await callTool("airdesign_read_skill", { name: "kit" }, session, host)
    expect(map.fields.text).toContain("kit/jobs/comparison")

    const name = "kit/jobs/comparison"
    const found = await callTool("airdesign_read_skill", { name }, session, host)
    expect(found.fields).toMatchObject({
      ok: true,
      name,
      text: expect.stringContaining("Shared services with manual triage"),
    })
    expect(found.fields.text).toContain('"block": "bar"')
    expect(found.fields.text).toContain('"block": "comparison"')

    const missing = await callTool("airdesign_read_skill", { name: "kit/jobs/anything" }, session, host)
    expect(missing.fields).toMatchObject({ ok: false, refusal: "field", field: "name" })
  })

  it("finds architecture blocks through the family linked from the explain need", async () => {
    const session = sessionFor()
    const host = memoryDecks(started)
    const read = (name: string) => callTool("airdesign_read_skill", { name }, session, host)
    const need = await read("kit/explain")
    const family = await read("kit/architecture-diagrams")

    expect(need.ok).toBe(true)
    expect(need.fields.text).toMatch(
      /^- Architecture and system diagrams \(\d+ blocks\)\. Read `kit\/architecture-diagrams`\.$/m,
    )
    expect(need.fields.text).toContain("- `decision-tree` (graph).")
    expect(family.ok).toBe(true)
    for (const block of ["architecture", "entity-relationship", "sequence-diagram", "system-context"]) {
      expect(need.fields.text).not.toContain(`- \`${block}\` (`)
      expect(family.fields.text).toContain(`- \`${block}\` (`)
      expect((await read(`kit/${block}`)).fields.text).toContain(`# ${block}\n`)
    }
    expect(family.fields.text).not.toContain("- `decision-tree` (")
  })

  it("serves one style for every library theme, each naming only that theme's colours and text styles", async () => {
    const themeIds = styles.map(({ id }) => id).sort()
    const sections = ["Identity", "Layout", "Token map", "Decoration", "Hierarchy", "Typography", "Parameters"]
    const session = sessionFor()
    const host = memoryDecks(started)
    const listed = await callTool("airdesign_get_style", {}, session, host)
    expect(listed.ok).toBe(true)
    const listedStyles = (listed.fields as { styles: { name: string; summary: string }[] }).styles
    expect(listedStyles.map(({ name }) => name)).toEqual(themeIds)

    for (const id of themeIds) {
      const theme = style(id)!.theme
      const known = new Set([...Object.keys(theme.colors), ...Object.keys(theme.textStyles), "heading", "body"])
      const opened = await callTool("airdesign_get_style", { name: id }, session, host)
      expect(opened.ok).toBe(true)
      const answer = opened.fields as { text: string; parameters: unknown[] }
      expect(answer.parameters.length).toBeGreaterThan(0)
      expect(answer.text.match(/^## .+$/gm)).toEqual(sections.map((section) => `## ${section}`))
      const tokenMap = answer.text.split("## Token map")[1]!.split("\n## ")[0]!
      const named = [...tokenMap.matchAll(/`([a-zA-Z0-9]+)(?:[+-]\d+)?`/g)].map((match) => match[1]!)
      expect(named.length).toBeGreaterThan(0)
      expect(named.filter((name) => !known.has(name))).toEqual([])
    }

    const missing = await callTool("airdesign_get_style", { name: "editorial-dark" }, session, host)
    expect(missing.ok).toBe(false)
    expect(missing.fields).toMatchObject({
      ok: false,
      refusal: "field",
      field: "name",
      available: themeIds,
    })
  })

  it("checks host admission on skill and style tool calls", async () => {
    const text = "Ninety tool calls in five minutes. The next tool call can run in 12 seconds."
    let calls = 0
    const host: DeckHost = {
      ...memoryDecks(started),
      admit: async () => {
        calls += 1
        return { ok: false, text }
      },
    }
    const session = sessionFor()
    const skill = await callTool("airdesign_read_skill", {}, session, host)
    expect(skill.ok).toBe(false)
    expect(skill.fields).toEqual({ ok: false, refusal: "rate", note: text })

    const styleAnswer = await callTool("airdesign_get_style", {}, session, host)
    expect(styleAnswer.ok).toBe(false)
    expect(styleAnswer.fields).toEqual({ ok: false, refusal: "rate", note: text })
    expect(calls).toBe(2)
  })

  it("lists every style with its summary and opens one by a lenient name", () => {
    const listed = getStyleTool({})
    expect(listed.fields).toEqual({
      ok: true,
      styles: styles.map(({ id }) => ({ name: id, summary: styleText(id)!.summary })),
      note: "Call airdesign_get_style with a style name to read its guide and parameters.",
    })

    const loaded = getStyleTool({ name: " editorial.md " })
    expect(loaded.fields).toEqual({
      ok: true,
      name: "editorial",
      text: styleText("editorial")!.markdown,
      parameters: styleText("editorial")!.parameters,
      note: "Style editorial. A variant goes in variables({ style, variant }).",
    })
  })

  it("opens a guide by a lenient name", () => {
    expect(readSkillTool({ name: " execute.md " }).fields).toEqual({
      ok: true,
      name: "execute",
      text: guide("execute")!.markdown,
      note: "Skill execute.",
    })
  })
})

describe("several guides in one call", () => {
  it("reads guides named with commas in one answer, in the order asked", () => {
    const answer = readSkillTool({ name: "outline, check-slide,kit" })
    expect(answer.ok).toBe(true)
    expect(answer.fields.names).toEqual(["outline", "check-slide", "kit"])
    const text = String(answer.fields.text)
    expect(text.indexOf("# Outline")).toBeLessThan(text.indexOf("# Check a slide"))
  })

  it("names every guide it does not hold", () => {
    const answer = readSkillTool({ name: "outline, nope, nada" })
    expect(answer.ok).toBe(false)
    expect(String(answer.fields.note)).toContain('No skill named "nope", "nada".')
  })

  it("stops before the answer grows past its size and names the guides left for the next call", () => {
    const asked = ["execute", "kit", "kit/jobs/comparison", "kit/jobs/trend"]
    const answer = readSkillTool({ name: asked.join(", ") })
    const read = answer.fields.names as string[]
    expect(read[0]).toBe("execute")
    expect(read.length).toBeLessThan(asked.length)
    expect(String(answer.fields.note)).toContain(`Read ${asked.slice(read.length).join(", ")} in another call.`)
  })
})
