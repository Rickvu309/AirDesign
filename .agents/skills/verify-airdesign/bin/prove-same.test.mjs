import { mkdtempSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { zipSync, strToU8 } from "fflate"
import { describe, expect, it } from "vitest"
import { pictureLines, rowsOfSame, sameTable, sameVerdict, wordingChanges } from "./prove-same.mjs"
import { nextCommand, readSetArgs, rowsFor } from "./prove-sets.mjs"
import { changedLines, pdfDifference, pdfWithoutDates, pptxDifference, savedLines } from "./same-read.mjs"
import { fileNames, screenNames } from "../views/same-journey.mjs"

const folder = mkdtempSync(path.join(os.tmpdir(), "prove-same-"))
const kept = (name, bytes) => {
  const file = path.join(folder, name)
  writeFileSync(file, bytes)
  return file
}

const savedAs = (made, more = {}) => ({
  ok: true,
  deck: `${made}${made}${made}${made}${made}${made}${made}${made}-1111-4222-8333-444455556666`,
  rev: 9,
  fold: {
    rev: 9,
    nodes: Object.fromEntries(
      [
        { id: `z${made}:9`, type: "shape", name: "Bar", rev: 7, parent: { id: `z${made}:1`, at: "a1" }, ...more },
        { id: `z${made}:2`, type: "shape", name: "Title", rev: 3, parent: { id: `z${made}:1`, at: "a0" } },
        { id: `z${made}:1`, type: "slide", rev: 1, parent: { id: "s:1", at: "a0" } },
        { id: "s:1", type: "deck", rev: 1, name: "Renewals" },
      ].map((node) => [node.id, node]),
    ),
    runs: { [`r${made}`]: { agent: `agent${made}`, started: 3, slide: `z${made}:1` } },
    onces: { [`once-${made}`]: 1 },
  },
})

const pdf = (when, id, word) =>
  `%PDF-1.4\n1 0 obj <</Creator (Chromium) /CreationDate (D:${when}) /ModDate (D:${when})>> endobj\n2 0 obj (${word}) endobj\ntrailer <</ID [<${id}> <${id}>]>>`

const pptx = (name, when, title, more = {}) =>
  kept(
    name,
    zipSync({
      "docProps/core.xml": strToU8(
        `<cp><dcterms:created xsi:type="dcterms:W3CDTF">${when}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${when}</dcterms:modified></cp>`,
      ),
      "ppt/slides/slide1.xml": strToU8(`<p:sld><a:t>${title}</a:t><a:off x="1"/></p:sld>`),
      ...more,
    }),
  )

const sideOf = (name, change = {}) => {
  const picture = kept(`${name}.png`, "picture")
  const saved = kept(`${name}.json`, JSON.stringify(savedAs(name.at(-1))))
  const screens = Object.fromEntries(screenNames.map((screen) => [screen, { picture, words: ["Share", "New slide"] }]))
  const files = {
    made: { file: saved },
    saved: { file: saved },
    png: { file: picture },
    pdf: { file: kept(`${name}.pdf`, pdf(name, "ab12", "Renewals")) },
    pptx: { file: pptx(`${name}.pptx`, name, "Renewals") },
  }
  return { name, manifest: { screens: { ...screens, ...change.screens }, files: { ...files, ...change.files } } }
}
const compare = async (pairs) => pairs.map(() => ({ same: false, share: 0.02 }))
const row = (rows, name) => rows.find((each) => each.name === name)

describe("what --same calls a difference", () => {
  it("is nothing for two decks made the same way, whatever their ids, revisions and dates", async () => {
    const rows = await rowsOfSame(sideOf("base-a"), sideOf("head-b"), compare)
    expect(rows).toHaveLength(screenNames.length + fileNames.length)
    expect(rows.filter(({ state }) => state !== "same")).toEqual([])
    expect(sameVerdict(rows, ["base a", "head b"], "/d.md").status).toBe("PASS")
  })

  it("names the screen and the exact lines of a reworded label", async () => {
    const head = sideOf("head-b")
    head.manifest.screens.Home.words = ["Share", "New page"]
    const rows = await rowsOfSame(sideOf("base-a"), head, compare)
    expect(row(rows, "Home")).toMatchObject({ name: "Home", state: "differs", lines: ["- New slide", "+ New page"] })
    expect(wordingChanges(rows)).toEqual(["- New slide    [Home]", "+ New page    [Home]"])
    const verdict = sameVerdict(rows, ["base a", "head b"], "/d.md")
    expect(verdict.status).toBe("FAIL")
    expect(verdict.evidence).toContain("1 differ: Home")
  })

  it("fails a screen neither side reached, and one only the base reached", async () => {
    const missed = { error: "locator.click: Timeout 30000ms exceeded." }
    const before = sideOf("base-a", { screens: { "Grid view": missed } })
    const after = sideOf("head-b", { screens: { "Grid view": missed, Home: undefined } })
    const rows = await rowsOfSame(before, { ...after, stopped: "Error: the agent could not place a block" }, compare)
    expect(row(rows, "Grid view").lines).toEqual([
      `not reached on base-a: ${missed.error}`,
      `not reached on head-b: ${missed.error}`,
    ])
    expect(row(rows, "Home").lines).toEqual(["not reached on head-b: Error: the agent could not place a block"])
    expect(sameVerdict(rows, ["base a", "head b"], "/d.md")).toMatchObject({ status: "FAIL" })
  })

  it("fails everything when a side's stack did not start", async () => {
    const rows = await rowsOfSame(sideOf("base-a"), { name: "head-b", error: "build failed" }, compare)
    expect(rows.every(({ state }) => state === "failed")).toBe(true)
  })

  it("fails an export that cannot be read instead of calling it the same", async () => {
    const head = sideOf("head-b", { files: { pptx: { file: kept("torn.pptx", "not a zip") } } })
    expect(row(await rowsOfSame(sideOf("base-a"), head, compare), "PowerPoint export").state).toBe("failed")
  })

  it("reports pictures that differ too faintly for the pixel compare", async () => {
    const pair = ["picture", kept("one.png", "1"), kept("two.png", "2")]
    const where = { x: 10, y: 20, w: 300, h: 40 }
    expect(await pictureLines([pair], async () => [{ same: true, share: 0, where }])).toEqual([
      "picture: faint, no pixel by more than 8 of 255, inside 300x40 at 10,20",
    ])
  })

  it("prints one line per screen with its first four differing lines", () => {
    const lines = Array.from({ length: 6 }, (_, at) => `- line ${String(at)}`)
    expect(
      sameTable([
        { name: "Home", state: "same", lines: [] },
        { name: "Editor", state: "differs", lines },
      ]),
    ).toEqual(["same     Home", "differs  Editor: - line 0 | - line 1 | - line 2 | - line 3 | and 2 more"])
  })

  it("counts the screens of a wording change that meets more than a few", () => {
    const rows = screenNames.slice(0, 5).map((name) => ({ name, state: "differs", lines: ["- Share"] }))
    expect(wordingChanges(rows, 3)).toEqual(["- Share    [5 screens]"])
  })
})

describe("the four readings", () => {
  it("keeps the lines two readings share and gives the rest in reading order", () => {
    expect(changedLines(["a", "b", "c", "d"], ["a", "x", "c", "d", "e"])).toEqual(["- b", "+ x", "+ e"])
    expect(changedLines([], ["a"])).toEqual(["+ a"])
  })

  it("reads layers in the order a person sees them and names the changed property", () => {
    expect(savedLines(savedAs("a"))).toEqual(savedLines(savedAs("b")))
    expect(changedLines(savedLines(savedAs("a")), savedLines(savedAs("b", { fills: ["accent2"] })))).toEqual([
      '+ layer-4.fills.0: "accent2"',
    ])
    expect(savedLines(savedAs("a")).join("\n")).not.toMatch(/za:|agenta|once/)
  })

  it("leaves a PDF's dates and file id out, and names what else differs", () => {
    expect(pdfWithoutDates(Buffer.from(pdf("2026", "aa", "Hi")))).toBe(
      pdfWithoutDates(Buffer.from(pdf("2027", "bb", "Hi"))),
    )
    const said = pdfDifference("one", "two", {
      read: (file) => Buffer.from(pdf("2026", "aa", file)),
      run: (_, [, file]) => `Title ${file}`,
    })
    expect(said).toEqual(["the file differs, first in 2 0 obj of 2 objects", "- Title one", "+ Title two"])
  })

  it("names each PowerPoint part that differs, never for its dates", () => {
    const before = pptx("before.pptx", "2026-12-24", "Renewals")
    expect(pptxDifference(before, pptx("later.pptx", "2027-01-01", "Renewals"))).toEqual([])
    expect(
      pptxDifference(before, pptx("changed.pptx", "2027-01-01", "Churn", { "ppt/media/1.png": strToU8("png") })),
    ).toEqual([
      "2 parts differ: ppt/media/1.png, ppt/slides/slide1.xml",
      "ppt/media/1.png: only on head",
      "ppt/slides/slide1.xml:",
      "- <a:t>Renewals</a:t>",
      "+ <a:t>Churn</a:t>",
    ])
  })
})

describe("asking for --same", () => {
  it("runs only that box, on the commits given, and is in no set", () => {
    const flags = readSetArgs(["--same", "--against", "abc123", "--head", "feature"])
    expect(flags).toMatchObject({ base: "abc123", head: "feature" })
    expect(rowsFor(flags).map(({ check }) => check)).toEqual(["same"])
    expect(rowsFor({ set: "VISIBLE" }).map(({ check }) => check)).not.toContain("same")
    expect(nextCommand(flags, { verdict: "NOT PROVEN", boxes: [{ evidence: "interrupted by SIGINT" }] })).toBe(
      "pnpm prove --same --base abc123 --head feature",
    )
  })
})
