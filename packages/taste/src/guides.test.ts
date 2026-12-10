import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { blocks, guide, guides, needs } from "./index.js"
import { definitions } from "./catalog/block-list.js"
import { families } from "./families/kit/index.js"
import { jobEvidence, jobMap, slideJobDescriptions } from "./families/kit/index.js"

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

const folders = guideFoldersIn(filesDir)
const folderOf = (name: string) => folders.find((folder) => folder.split("/").at(-1) === name)!
const skillFile = (name: string) => readFileSync(path.join(filesDir, folderOf(name), "SKILL.md"), "utf8")
const linesOf = (name: string) => skillFile(name).trimEnd().split("\n").length

describe("guides", () => {
  const all = guides()
  const listed = all.map((each) => each.name)
  const kit = all.find(({ name }) => name === "kit")

  it("reads every SKILL.md folder as a guide named by its own folder, each name once", () => {
    expect(listed).toEqual(folders.map((folder) => folder.split("/").at(-1)!).sort())
    expect(new Set(listed).size).toBe(listed.length)
    expect(listed).toEqual(expect.arrayContaining(["air-mode", "execute", "look", "kit"]))
    for (const each of all) {
      expect(each.folder).toBe(folderOf(each.name).split("/")[0])
      const raw = skillFile(each.name)
      expect(raw.startsWith(`---\nname: ${each.name}\n`)).toBe(true)
      expect(each.description.length).toBeGreaterThan(0)
      expect(each.description.length).toBeLessThanOrEqual(1024)
    }
  })

  it("reads each guide body and fills the kit’s map of needs", () => {
    for (const each of guides()) {
      const raw = skillFile(each.name)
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

  it("names on one page every slide job and, under each kind of evidence, the blocks that show it", () => {
    const markdown = guide("kit/jobs")?.markdown ?? ""
    const lines = markdown.split("\n")
    expect(lines.filter((line) => line.startsWith("- `")).map((line) => /^- `([a-z-]+)`/.exec(line)?.[1])).toEqual(
      Object.keys(slideJobDescriptions),
    )
    expect(lines).toContain(
      "  - Volumes, their parts or a related rate over time: area, column-with-line, stacked-column.",
    )
    expect(lines.filter((line) => line.startsWith("  - ")).length).toBe(
      Object.values(jobEvidence).reduce((count, evidence) => count + evidence.length, 0),
    )
    expect(Buffer.byteLength(markdown)).toBeLessThan(11_000)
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
        const bytes = readFileSync(path.join(filesDir, folderOf(each.name), file.path))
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
    expect(guide("air-mode")?.name).toBe("air-mode")
    for (const name of [
      "",
      "air-mode.md",
      " air-mode",
      "slides",
      "index",
      "playbooks/new-deck",
      "procedures/kit",
      "styles",
      "styles/editorial",
      "../package.json",
      "/etc/passwd",
      "missing",
    ])
      expect(guide(name), name).toBeUndefined()
  })

  it("lists only air-mode and the playbooks; every other guide is read by name", () => {
    expect(all.filter((each) => each.listed).map((each) => each.folder)).toEqual(
      expect.arrayContaining(["air-mode", "playbooks"]),
    )
    for (const each of all)
      expect(each.listed, each.name).toBe(each.folder === "air-mode" || each.folder === "playbooks")
    expect(guide("kit/bar")?.listed).toBe(false)
  })

  it.each([
    ["air-mode", "", 60],
    ["playbooks", "Read when ", 25],
    ["principles", "Apply when ", 12],
    ["rules", "Apply ", 12],
    ["procedures", "Run ", 0],
  ])("opens each %s description with %j and keeps it short", (folder, opening, most) => {
    const held = all.filter((each) => each.folder === folder)
    expect(held.length).toBeGreaterThan(0)
    for (const each of held) {
      expect(each.description.startsWith(opening), each.name).toBe(true)
      if (most > 0) expect(linesOf(each.name), each.name).toBeLessThanOrEqual(most)
    }
  })

  it("gives each playbook an owner and a reply", () => {
    for (const each of all.filter((guide) => guide.folder === "playbooks")) {
      expect(each.markdown, each.name).toMatch(/^\*\*You own [^*]+\.\*\*/m)
      expect(each.markdown, each.name).toMatch(/^\*\*Reply:\*\* /m)
    }
  })

  it("says in each rule whether get() checks it, naming the problem it reports", () => {
    for (const each of all.filter((guide) => guide.folder === "rules"))
      expect(each.markdown, each.name).toMatch(
        /\n\n`get\(\)` (checks it: problem `[a-z-]+`(, `[a-z-]+`)*( or `[a-z-]+`)?|does not check it yet, so check it yourself)\.$/,
      )
  })

  it.each([
    ["12 words or fewer", ["air-mode", "title-length"]],
    ["40 words", ["air-mode", "body-length"]],
    ["5 to 8 slides", ["deck-length"]],
    ["zero baseline", ["zero-baseline"]],
    ["re-add every total", ["recompute-totals"]],
  ])("states the limit %j in its rule, and only air-mode repeats it word for word", (limit, sayers) => {
    const saying = all
      .filter((each) => each.markdown.toLowerCase().includes(limit.toLowerCase()))
      .map((each) => each.name)
    expect(saying).toEqual(sayers)
  })
})
