import { products } from "@airdesign/doom"
import { guide, guides, offeredStyles, productFormats, style, styleText } from "@airdesign/taste"
import { describe, expect, it } from "vitest"

import { callTool, type DeckHost, type Session } from "./index.js"
import {
  adminGuide,
  bundledGuides,
  bundledNote,
  bundledPages,
  filmFirst,
  filmIndexNote,
  openFileNotes,
} from "./instructions.js"
import { getStyleTool, readSkillTool } from "./skill-tools.js"
import { agent } from "./testing/kit-copy.js"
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
      guides("deck")
        .filter((each) => each.folder === "air-mode" || each.folder === "playbooks")
        .map((each) => each.name),
    )
    expect(index.skills.map((skill) => skill.name)).not.toContain("execute")
    expect(index.text).toContain("Start with `air-mode`")
    for (const each of guides("deck").filter(({ name }) => name !== adminGuide)) {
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
      available: guides("deck")
        .map((entry) => entry.name)
        .filter((name) => name !== adminGuide),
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
      /^- Architecture tables and maps \(\d+ blocks\)\. Read `kit\/architecture-diagrams`\.$/m,
    )
    expect(need.fields.text).toContain("- `decision-tree` (graph).")
    expect(family.ok).toBe(true)
    for (const block of ["capability-map", "rack", "state-machine", "subnet-plan"]) {
      expect(need.fields.text).not.toContain(`- \`${block}\` (`)
      expect(family.fields.text).toContain(`- \`${block}\` (`)
      expect((await read(`kit/${block}`)).fields.text).toContain(`# ${block}\n`)
    }
    expect(family.fields.text).not.toContain("- `decision-tree` (")
  })

  it("serves the offered theme, naming only its own colours and text styles", async () => {
    const themeIds = offeredStyles.map(({ id }) => id).sort()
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
      styles: offeredStyles.map(({ id }) => ({ name: id, summary: styleText(id)!.summary })),
      note: "Call airdesign_get_style with a style name to read its guide and parameters.",
    })

    const loaded = getStyleTool({ name: " house.md " })
    expect(loaded.fields).toEqual({
      ok: true,
      name: "house",
      text: styleText("house")!.markdown,
      parameters: styleText("house")!.parameters,
      note: "Style house.",
    })
  })

  it("opens a guide by a lenient name", () => {
    expect(readSkillTool({ name: " execute.md " }, true).fields).toEqual({
      ok: true,
      name: "execute",
      text: guide("execute", "deck")!.markdown,
      note: "Skill execute.",
    })
  })

  it.each(products)("hands an agent on a %s every guide it needs when it reads one, else one", (on) => {
    for (const name of bundledGuides[on]) {
      expect(readSkillTool({ name: `${on}/${name}` }, false).fields).toEqual({
        ok: true,
        name,
        text: bundledPages(on),
        note: `Skill ${name}. ${bundledNote(on)}`,
      })
    }
    const alone = on === "motion" ? "film-ideas" : "compose"
    expect(readSkillTool({ name: `${on}/${alone}` }, false).fields).toMatchObject({
      text: guide(alone, on)!.markdown,
    })
  })

  it("opens a page's guide by its own name or behind page/, and never lets an open page change what a deck reads", async () => {
    const { call, decks, made } = agent(productFormats.page[0]!.size)
    const { deck } = await made()
    const open: DeckHost = { ...decks, openTab: () => ({ deck: deck as never }) as never }
    const read = async (name?: string, host = open) =>
      (await callTool("airdesign_read_skill", name === undefined ? {} : { name }, sessionFor(), host)).fields as {
        readonly skills?: readonly { readonly name: string }[]
        readonly text?: string
      }
    const listed = (await read()).skills?.map(({ name }) => name)
    expect(listed).toContain("new-deck")
    expect(listed).not.toContain("new-page")
    expect((await read("air-mode")).text).toBe(bundledPages("deck"))
    expect((await read("action-title")).text).toBe(guide("action-title", "deck")!.markdown)
    expect((await read("compose")).text).toBe(guide("compose", "deck")!.markdown)
    expect((await read("deck/compose")).text).toBe(guide("compose", "deck")!.markdown)
    expect((await read("page/compose")).text).toBe(guide("compose", "page")!.markdown)
    expect((await read("new-page")).text).toBe(bundledPages("page"))
    expect((await read("page/air-mode")).text).toBe(bundledPages("page"))
    expect((await read("real-size")).text).toBe(guide("real-size", "page")!.markdown)
    for (const name of ["new-ad", "ad"]) expect((await read(name)).text).toBe(guide(name, "page")!.markdown)
    const sent = expect.stringMatching(
      /read `new-page` with airdesign_read_skill before you design.*For an ad, read `new-ad` as well/,
    )
    expect((await call("execute", { deck, script: "get()" })).fields).toMatchObject({
      result: { product: "page", note: sent },
    })
    expect((await callTool("airdesign_get_app_state", {}, sessionFor(), open)).fields).toMatchObject({ note: sent })
  })

  it.each(products)(
    "sends an outside agent that reads a deck's guide beside an open %s to that file's guides",
    async (on) => {
      const { decks, made } = agent(on === "deck" ? undefined : productFormats[on][0]!.size)
      const { deck } = await made()
      const open: DeckHost = { ...decks, openTab: () => ({ deck: deck as never }) as never }
      const noteOf = async (name: string, guided: boolean, host: DeckHost) =>
        (await callTool("airdesign_read_skill", { name }, { ...sessionFor(), guided }, host)).fields.note
      const sent = { deck: "", page: ` ${openFileNotes.page[0]}`, motion: ` ${openFileNotes.motion[0]}` }[on]
      const start = ["air-mode", " air-mode.md "]
      if (on === "motion") for (const name of start) expect(await noteOf(name, false, open)).toBe(filmFirst)
      for (const name of [...(on === "motion" ? [] : start), "new-deck", "compose"])
        expect(await noteOf(name, false, open), name).toBe(`${String(await noteOf(name, false, decks))}${sent}`)
      const pagesOwn = on === "motion" ? sent : ""
      expect(await noteOf("new-page", false, open)).toBe(`${String(await noteOf("new-page", false, decks))}${pagesOwn}`)
      for (const name of ["page/air-mode", "deck/air-mode"])
        expect(await noteOf(name, false, open), name).toBe(await noteOf(name, false, decks))
      expect(await noteOf("air-mode", true, open)).toBe(await noteOf("air-mode", true, decks))
      const same = guides("deck").find(
        ({ name, markdown }) => name !== "admin" && guide(name, "page")?.markdown === markdown,
      )!
      const missing: DeckHost = { ...decks, openTab: () => ({ deck: "missing" as never }) as never }
      expect(await noteOf(same.name, false, open)).toBe(
        `${String(await noteOf(same.name, false, decks))}${on === "motion" ? sent : ""}`,
      )
      expect(await noteOf("air-mode", false, missing)).toBe(await noteOf("air-mode", false, decks))
    },
  )

  it("hands an outside agent beside an open film the film's guides when it starts with air-mode", async () => {
    const { decks, made } = agent(productFormats.motion[0]!.size)
    const { deck } = await made()
    const open: DeckHost = { ...decks, openTab: () => ({ deck: deck as never }) as never }
    const read = async (name?: string) =>
      (await callTool("airdesign_read_skill", name === undefined ? {} : { name }, sessionFor(), open)).fields
    expect(await read("air-mode")).toMatchObject({ name: "new-film", text: bundledPages("motion") })
    expect(await read("deck/air-mode")).toMatchObject({ name: "air-mode", text: bundledPages("deck") })
    expect(await read("photo")).toMatchObject({ note: "Skill photo." })
    expect(await read()).toMatchObject({ ok: true, note: filmIndexNote })
  })

  it("sends an outside agent beside an open page to new-ad for an ad, and an outside bundle keeps to four guides", () => {
    expect(openFileNotes.page[0]).toContain("read `new-page` instead, and `new-ad` as well for an ad")
    expect(bundledGuides.page).toEqual(["air-mode", "new-page", "execute", "look"])
  })

  it("finds a page's guides in a page and a deck's in a deck, each by a name that opens it", async () => {
    const guidesFound = async (size: { readonly w: number; readonly h: number } | undefined, query: string) => {
      const { call, made } = agent(size as never)
      const { deck } = await made()
      const script = `find({ query: ${JSON.stringify(query)}, kind: "guide", limit: 20 }).found.map(({ use }) => use)`
      return (await call("execute", { deck, script })).fields.result as readonly string[]
    }
    const [inPage, inDeck] = [productFormats.page[0]!.size, undefined]
    expect((await guidesFound(inPage, "a poster for a jazz night"))[0]).toBe(
      'airdesign_read_skill({ name: "page/new-page" })',
    )
    const calls = [...(await guidesFound(inPage, "new deck")), ...(await guidesFound(inPage, "title length outline"))]
    for (const use of calls) expect(guide(/page\/([\w/-]+)/.exec(use)![1]!, "page"), use).toBeDefined()
    expect(await guidesFound(inDeck, "new deck")).toContain('airdesign_read_skill({ name: "new-deck" })')
    expect((await guidesFound(inDeck, "a poster for a jazz night")).join()).not.toContain("page")
  })

  it("points an empty search to the block guide of the open file's product", async () => {
    const nextIn = async (size: { readonly w: number; readonly h: number } | undefined) => {
      const { call, made } = agent(size as never)
      const { deck } = await made()
      return (
        await call("execute", {
          deck,
          script: 'find({ query: "qqqq zzzz" }).next',
        })
      ).fields.result
    }
    expect(await nextIn(productFormats.page[0]!.size)).toContain('"page/kit"')
    expect(await nextIn(undefined)).toContain('"kit"')
  })

  it("says nothing of a page when it reads a deck", async () => {
    const { call, decks, made } = agent()
    const { deck } = await made()
    const open: DeckHost = { ...decks, openTab: () => ({ deck: deck as never }) as never }
    const state = await callTool("airdesign_get_app_state", {}, sessionFor(), open)
    expect(state.fields.note).toBe("A deck is open in AirDesign.")
    expect(JSON.stringify((await call("execute", { deck, script: "get()" })).fields)).not.toContain("new-page")
  })

  it.each(["page/", "deck/new-page", "page/new-deck", "page/admin", "deck/admin", "PAGE/compose", "page/../execute"])(
    "refuses %s",
    (name) => {
      expect(readSkillTool({ name }, true).fields).toMatchObject({ ok: false, field: "name" })
    },
  )
})
