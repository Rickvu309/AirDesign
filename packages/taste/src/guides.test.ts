import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { blocks, guide, guides, needs } from "./index.js"
import { definitions } from "./blocks/block-list.js"
import { families } from "./blocks/families.js"
import { jobMap } from "./blocks/slide-jobs.js"

const filesDir = fileURLToPath(new URL("../files", import.meta.url))
const blockCases = blocks()
const casesByNeed = new Map(Object.keys(needs).map((need) => [need, blockCases.filter((block) => block.need === need)]))
const blockLine = ({ name, layout, purpose }: (typeof definitions)[number]) => `- \`${name}\` (${layout}). ${purpose}`

function guideFoldersIn(dir: string, prefix = ""): string[] {
  const found: string[] = []
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`
    if (entry.isDirectory()) found.push(...guideFoldersIn(path.join(dir, entry.name), relative))
    else if (entry.name === "SKILL.md") found.push(prefix)
  }
  return found.sort()
}

const needLine = (need: string, when: string) => {
  const count = casesByNeed.get(need)?.length ?? 0
  return `- \`kit/${need}\` (${String(count)} ${count === 1 ? "block" : "blocks"}). ${when}`
}

const sha256 = (bytes: Uint8Array) => `sha256:${createHash("sha256").update(bytes).digest("hex")}`

describe("guides", () => {
  const all = guides()
  const listed = all.map((each) => each.name)
  const kit = all.find(({ name }) => name === "kit")

  it("reads every SKILL.md folder as a guide named by its path", () => {
    expect(listed).toEqual(guideFoldersIn(filesDir))
    expect(listed).toEqual(expect.arrayContaining(["execute", "look"]))
    for (const each of all) {
      const raw = readFileSync(path.join(filesDir, each.name, "SKILL.md"), "utf8")
      expect(raw.startsWith(`---\nname: ${each.name.split("/").at(-1)!}\n`)).toBe(true)
      expect(each.description.length).toBeGreaterThan(0)
      expect(each.description.length).toBeLessThanOrEqual(1024)
    }
  })

  it("reads each guide body and fills the kit’s map of needs", () => {
    for (const each of guides()) {
      const raw = readFileSync(path.join(filesDir, each.name, "SKILL.md"), "utf8")
      const body = raw.slice(raw.indexOf("\n---\n", 4) + 5).trim()
      expect(guide(each.name)).toEqual(each)
      if (each.name === "kit") {
        const [before, after] = body.replace("{{jobs}}", jobMap).split("{{needs}}")
        expect(each.markdown.startsWith(before!)).toBe(true)
        expect(each.markdown.endsWith(after!)).toBe(true)
        for (const [need, when] of Object.entries(needs)) expect(each.markdown).toContain(needLine(need, when))
      } else expect(each.markdown).toBe(body)
    }
  })

  it.each(blockCases)("keeps $name off the kit's map of needs", ({ name }) => {
    expect(kit?.markdown).not.toContain(`\`${name}\``)
  })

  it.each(Object.entries(needs))("lists ungrouped %s blocks on their need page, one line each", (need, when) => {
    expect(listed).not.toContain(`kit/${need}`)
    const page = guide(`kit/${need}`)
    expect(page?.description).toBe(when)
    const lines = page?.markdown.split("\n").filter((line) => line.startsWith("- `")) ?? []
    expect(lines).toEqual(
      definitions.filter((block) => block.need === need && block.family === undefined).map(blockLine),
    )
  })

  it.each(Object.entries(families))("lists the %s family members on their own page", (family, { description }) => {
    expect(Object.keys(needs)).not.toContain(family)
    expect(blockCases.map(({ name }) => name)).not.toContain(family)
    expect(listed).not.toContain(`kit/${family}`)
    const page = guide(`kit/${family}`)
    expect(page?.description).toBe(description)
    const lines = page?.markdown.split("\n").filter((line) => line.startsWith("- `")) ?? []
    expect(lines).toEqual(definitions.filter((block) => block.family === family).map(blockLine))
  })

  it("lists the bar and options table on their needs' pages", () => {
    expect(guide("kit/prove")?.markdown).toContain("- `bar` (plot). Rank categories.")
    expect(guide("kit/compare")?.markdown).toContain("- `options-table` (grid).")
  })

  it.each(blockCases)("names $name separately from its need", ({ name, need }) => {
    expect(Object.keys(needs), name).not.toContain(name)
    expect(Object.keys(needs), name).toContain(need)
  })

  it.each(blockCases)("opens $name's details without adding it to the skill listing", ({ name, props }) => {
    const detail = `kit/${name}`
    expect(listed).not.toContain(detail)
    const markdown = guide(detail)?.markdown
    expect(markdown).toContain("Minimum box")
    expect(markdown).toContain("Default box")
    for (const [key, { type, default: value }] of Object.entries(props))
      expect(markdown).toContain(`- \`${key}\` (${type}). Default \`${JSON.stringify(value)}\`.`)
  })

  it("serves each kit piece as its line from the kit guide, with the copy call that places it", () => {
    const kit = guide("kit")?.markdown ?? ""
    for (const name of [
      "cover",
      "logo-cover",
      "co-brand-header",
      "partner-wall",
      "logo-strip",
      "cloud-zone",
      "service-card",
    ]) {
      const page = guide(`kit/${name}`)?.markdown ?? ""
      const line = kit.split("\n").find((each) => each.startsWith(`- \`kit/${name}\` (`))
      expect(line, name).toBeDefined()
      expect(page, name).toContain(line!.slice(2))
      expect(page, name).toContain(`copy({ from: "kit/${name}", parent: slide })`)
    }
  })

  it("shows the bar's box bindings and refuses an inexact path", () => {
    expect(guide("kit/bar")?.markdown).toContain("Width `layout.region.bar.w`, height `layout.region.body.h`")
    expect(guide("kit/../bar")).toBeUndefined()
  })

  it("lists every file of a guide with the digest and size of its bytes", () => {
    for (const each of guides()) {
      expect(each.files[0]?.path).toBe("SKILL.md")
      for (const file of each.files) {
        const bytes = readFileSync(path.join(filesDir, each.name, file.path))
        if (each.name === "kit" && file.path === "SKILL.md") {
          expect(new TextDecoder().decode(file.bytes)).toBe(
            bytes
              .toString()
              .replace("{{jobs}}", jobMap)
              .replace(
                "{{needs}}",
                Object.entries(needs)
                  .map(([need, when]) => needLine(need, when))
                  .join("\n"),
              ),
          )
        } else expect(file.bytes).toEqual(new Uint8Array(bytes))
        expect(file.size).toBe(file.bytes.byteLength)
        expect(file.digest).toBe(sha256(file.bytes))
      }
    }
    expect(guide("kit")?.files.map((file) => file.path)).toContain("cover.json")
  })

  it("holds no share circle and no standalone avoid or review guide", () => {
    const names = guides().map((each) => each.name)
    for (const gone of ["avoid", "review", "charts/donut"]) expect(names, gone).not.toContain(gone)
  })

  it("reads a guide only by its exact name", () => {
    expect(guide("slides")?.name).toBe("slides")
    for (const name of [
      "",
      "slides.md",
      " slides",
      "index",
      "charts",
      "styles",
      "styles/editorial",
      "../package.json",
      "/etc/passwd",
      "missing",
    ])
      expect(guide(name), name).toBeUndefined()
  })

  it("reads the style and the outline before building slides", () => {
    const markdown = (guide("slides")?.markdown ?? "").replace(/[ \t]+/g, " ")
    const steps = [
      "airdesign_get_style {name: <style>}",
      "Action title | Evidence | Slide job",
      "Read the titles in order.",
      "variables({ style, variant })",
      'airdesign_read_skill({ name: "kit/jobs/<job>" })',
    ]
    const positions = steps.map((step) => markdown.indexOf(step))
    expect(positions).not.toContain(-1)
    expect(positions).toEqual(positions.toSorted((first, second) => first - second))
  })

  it("states the title limit without a trigger, in the router and every Headlines pause", () => {
    expect(guide("slides")?.markdown).toMatch(/12 words or fewer/)
    const playbooks = guides().filter((each) => each.name.startsWith("playbooks/"))
    expect(playbooks.length).toBe(5)
    for (const each of playbooks) {
      const headlines = each.markdown.split(/\n(?=## )/).find((section) => section.startsWith("## Pause 3: Headlines"))
      expect(headlines, each.name).toMatch(/12 words or fewer/)
    }
  })

  it.each([
    ["slides", 50],
    ["playbooks/", 70],
  ])("keeps %s within %i lines", (prefix, most) => {
    const named = guides().filter((each) =>
      prefix.endsWith("/") ? each.name.startsWith(prefix) : each.name === prefix,
    )
    expect(named.length).toBeGreaterThan(0)
    for (const each of named) {
      const lines = readFileSync(path.join(filesDir, each.name, "SKILL.md"), "utf8")
        .trimEnd()
        .split("\n").length
      expect(lines, each.name).toBeLessThanOrEqual(most)
    }
  })

  it("leads each playbook description with the moment to read it", () => {
    const playbooks = guides().filter((each) => each.name.startsWith("playbooks/"))
    expect(playbooks.length).toBe(5)
    for (const each of playbooks) expect(each.description, each.name).toMatch(/^Read when /)
    for (const each of guides()) expect(each.description, each.name).not.toMatch(/before you design/i)
  })
})
