import { createHash } from "node:crypto"
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { type Product, products } from "@airdesign/doom"

import { forProduct, readBy } from "./for-product.js"
import { blocks, guide, guides } from "./index.js"
import { needs } from "./variables/index.js"
import { offeredBlocks } from "./catalog/offered-blocks.js"
import { families } from "./families/kit/index.js"
import { jobMap } from "./families/kit/index.js"
import { fixedFacts } from "./tree/index.js"

const filesDir = fileURLToPath(new URL("../files", import.meta.url))
const blockCases = blocks()
const definitions = offeredBlocks()
const casesByNeed = new Map(
  Object.keys(needs).map((need) => [need, definitions.filter((block) => block.need === need)]),
)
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
const shownTo = (name: string, product: Product) => forProduct(skillFile(name), product)
const linesOf = (name: string, product: Product) => shownTo(name, product).trimEnd().split("\n").length
const foldersOf = (product: Product) => folders.filter((folder) => readBy(folder.split("/").at(-1)!, product))

describe.each(["deck", "page"] as const)("the guides a %s reads", (product) => {
  const all = guides(product)
  const listed = all.map((each) => each.name)
  const kit = all.find(({ name }) => name === "kit")

  it("reads every SKILL.md folder as a guide named by its own folder, each name once", () => {
    expect(listed).toEqual(
      foldersOf(product)
        .map((folder) => folder.split("/").at(-1)!)
        .sort(),
    )
    expect(new Set(listed).size).toBe(listed.length)
    expect(listed).toEqual(expect.arrayContaining(["air-mode", "execute", "look", "kit"]))
    for (const each of all) {
      expect(each.folder).toBe(folderOf(each.name).split("/")[0])
      const raw = shownTo(each.name, product)
      expect(raw.startsWith(`---\nname: ${each.name}\n`)).toBe(true)
      expect(each.description.length).toBeGreaterThan(0)
      expect(each.description.length).toBeLessThanOrEqual(1024)
    }
  })

  it("reads each guide body and fills the kit’s map of needs", () => {
    for (const each of all) {
      const raw = shownTo(each.name, product)
      const body = raw.slice(raw.indexOf("\n---\n", 4) + 5).trim()
      expect(guide(each.name, product)).toEqual(each)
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
    const page = guide(`kit/${need}`, product)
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
    const page = guide(`kit/${family}`, product)
    expect(page?.description).toBe(description)
    const lines = page?.markdown.split("\n").filter((line) => line.startsWith("- `")) ?? []
    expect(lines).toEqual(definitions.filter((block) => block.family === family).map(blockLine))
  })

  it("lists the bar and options table on their needs' pages", () => {
    expect(guide("kit/prove", product)?.markdown).toContain("- `bar` (plot). Rank categories.")
    expect(guide("kit/compare", product)?.markdown).toContain("- `options-table` (grid).")
  })

  it.each(blockCases)("names $name separately from its need", ({ name, need }) => {
    expect(Object.keys(needs), name).not.toContain(name)
    expect(Object.keys(needs), name).toContain(need)
  })

  it.each(blockCases)("opens $name's details without adding it to the skill listing", ({ name, props }) => {
    const detail = `kit/${name}`
    expect(listed).not.toContain(detail)
    const markdown = guide(detail, product)?.markdown
    expect(markdown).toContain("Minimum box")
    expect(markdown).toContain("Default box")
    for (const [key, { type, default: value }] of Object.entries(props)) {
      const said = JSON.stringify(value)
      const shown =
        Array.isArray(value) && said.length > fixedFacts.guideDefaultChars
          ? `a sample of ${String(value.length)} items; the first is \`${JSON.stringify(value[0])}\``
          : `\`${said}\``
      expect(markdown).toContain(`- \`${key}\` (${type}). Default ${shown}.`)
    }
  })

  it("serves each kit piece as its line from the kit guide, with the copy call that places it", () => {
    const kit = guide("kit", product)?.markdown ?? ""
    for (const name of [
      "cover",
      "logo-cover",
      "co-brand-header",
      "partner-wall",
      "logo-strip",
      "cloud-zone",
      "service-card",
    ]) {
      const page = guide(`kit/${name}`, product)?.markdown ?? ""
      const line = kit.split("\n").find((each) => each.startsWith(`- \`kit/${name}\` (`))
      expect(line, name).toBeDefined()
      expect(page, name).toContain(line!.slice(2))
      expect(page, name).toContain(`copy({ from: "kit/${name}", parent: slide })`)
    }
  })

  it("shows the bar's box bindings and refuses an inexact path", () => {
    expect(guide("kit/bar", product)?.markdown).toContain("Width `layout.region.bar.w`, height `layout.region.body.h`")
    expect(guide("kit/../bar", product)).toBeUndefined()
  })

  it("lists every file of a guide with the digest and size of its bytes", () => {
    for (const each of all) {
      expect(each.files[0]?.path).toBe("SKILL.md")
      for (const file of each.files) {
        const written = readFileSync(path.join(filesDir, folderOf(each.name), file.path))
        const bytes = file.path === "SKILL.md" ? Buffer.from(shownTo(each.name, product)) : written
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
    expect(guide("kit", product)?.files.map((file) => file.path)).toContain("cover.json")
  })

  it("holds no share circle and no standalone avoid or review guide", () => {
    const names = all.map((each) => each.name)
    for (const gone of ["avoid", "review", "charts/donut"]) expect(names, gone).not.toContain(gone)
  })

  it("reads a guide only by its exact name", () => {
    expect(guide("air-mode", product)?.name).toBe("air-mode")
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
      expect(guide(name, product), name).toBeUndefined()
  })

  it("lists only air-mode and the playbooks; every other guide is read by name", () => {
    expect(all.filter((each) => each.listed).map((each) => each.folder)).toEqual(
      expect.arrayContaining(["air-mode", "playbooks"]),
    )
    for (const each of all)
      expect(each.listed, each.name).toBe(each.folder === "air-mode" || each.folder === "playbooks")
    expect(guide("kit/bar", product)?.listed).toBe(false)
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
      if (most > 0) expect(linesOf(each.name, product), each.name).toBeLessThanOrEqual(most)
    }
  })

  it("gives each playbook an owner and a reply", () => {
    for (const each of all.filter((guide) => guide.folder === "playbooks")) {
      expect(each.markdown, each.name).toMatch(/^\*\*You own [^*]+\.\*\*/m)
      expect(each.markdown, each.name).toMatch(/^\*\*Reply:\*\* /m)
    }
  })

  it("says in each rule whether get() checks it, findings() advises on it or the screenshot judges it", () => {
    for (const each of all.filter((guide) => guide.folder === "rules"))
      expect(each.markdown, each.name).toMatch(
        /\n\n(`get\(\)` (checks it: problem `[a-z-]+`(, `[a-z-]+`)*( or `[a-z-]+`)?|does not check it yet, so check it yourself|leaves it to you: judge it on the screenshot)|`findings\(\)` advises on it: advisory `[a-z-]+`)\.$/,
      )
  })
})

describe("guides that differ by product", () => {
  it.each([
    ["12 words or fewer", "title-length"],
    ["40 words", "body-length"],
    ["5 to 8 slides", "deck-length"],
    ["zero baseline", "zero-baseline"],
    ["re-add every total", "recompute-totals"],
  ])("states the limit %j in the %s rule alone", (limit, owner) => {
    const saying = guides("deck")
      .filter((each) => each.markdown.toLowerCase().includes(limit.toLowerCase()))
      .map((each) => each.name)
    expect(saying).toEqual([owner])
  })

  it("gives a deck no page guide, and a page no guide that plans, titles or fills slides", () => {
    const named = (product: Product) => guides(product).map(({ name }) => name)
    const [deck, page] = [named("deck"), named("page")]
    expect(page.filter((name) => !deck.includes(name)).sort()).toEqual(
      [
        "ad",
        "every-size",
        "new-ad",
        "new-page",
        "no-slide-furniture",
        "one-message",
        "page-edge",
        "real-size",
        "three-levels",
      ].sort(),
    )
    expect(deck.filter((name) => !page.includes(name)).sort()).toEqual(
      [
        "action-title",
        "body-length",
        "deck-length",
        "fill-the-body",
        "from-template",
        "interior-concept",
        "live-or-read-alone",
        "mood-board",
        "new-deck",
        "one-slide-one-claim",
        "outline",
        "readable-size",
        "redesign-deck",
        "title-length",
        "titles-tell-the-story",
      ].sort(),
    )
  })

  it("leaves no product mark in any guide", () => {
    for (const each of products.flatMap((product) => guides(product)))
      expect(`${each.description}\n${each.markdown}`, each.name).not.toMatch(/\{\{(deck|page|motion|end)\}\}/)
  })
})

const slideSteps =
  /after the cover|adds? a slide|first content slide|no later slide|below the title|\bsize\.\d+|skip the cover|separate slide/iu
const prose = (text: string) => text.replaceAll(/```[\s\S]*?```/gu, "")

it("never sends an agent on a page to a cover, another slide or a slide's own type size", () => {
  const told = guides("page").flatMap(({ name, markdown }) =>
    prose(markdown)
      .split("\n")
      .filter((line) => slideSteps.test(line))
      .map((line) => `${name}: ${line.slice(0, 120)}`),
  )
  expect(told).toEqual([])
})
