import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { readsMarks, scanMarks } from "../source-checks/banned-marks.mjs"
import { changelogFaults, cleanTitle, parseChangelog, readChangelog, renderChangelog, sortPull } from "./changelog.mjs"

const pull = (title, files, body = "") => sortPull({ title, files, body })

test("a pull request is sorted by the reader its title names, then by the files it touched", () => {
  assert.equal(pull("Add a gate step", ["tooling/gate/gate.mjs", "apps/web/src/a.test.tsx"]), "internal")
  assert.equal(pull("Move the blocks into folders", ["packages/taste/src/a.ts"]), "internal")
  assert.equal(pull("Make pnpm check faster", ["apps/web/src/a.ts"]), "internal")
  assert.equal(pull("fix(studio): distinguish connecting from offline", ["apps/web/src/a.tsx"]), "fixes")
  assert.equal(pull("Fix a moved box losing its text", ["apps/web/src/editor/a.tsx"]), "fixes")
  assert.equal(pull("Keep a chart linked", ["packages/doom/src/a.ts"], "It broke.\n\nFixes #12"), "fixes")
  assert.equal(pull("Let a person resize a block", ["packages/agent/src/a.ts"]), "people")
  assert.equal(pull("Name the prop in every agent refusal", ["apps/web/src/a.tsx"]), "agents")
  assert.equal(pull("Read a slide's words", ["packages/mcp/src/a.ts", "packages/agent/src/b.ts"]), "agents")
  assert.equal(pull("Apply settings on merge", [".railway/railway.ts"]), "selfHost")
  assert.equal(pull("Take migrations from one file each", ["apps/api/src/platform/migrations/25.sql"]), "selfHost")
  assert.equal(pull("Draw the toolbar flat", ["apps/web/src/editor/toolbar.tsx", "packages/mcp/src/a.ts"]), "people")
  const tree = "![Result](https://github.com/o/r/releases/download/proof-8/a.png)\n\n**Result.** ok"
  assert.equal(pull("Draw the label", ["packages/taste/src/a.ts"], tree), "people")
})

test("a title keeps its words, loses a banned mark or a closing full stop, and is refused for a secret or a firm", () => {
  assert.deepEqual(cleanTitle("Show the logo — never move it"), { title: "Show the logo, never move it" })
  assert.deepEqual(cleanTitle("Show logo—row"), { title: "Show logo, row" })
  assert.deepEqual(cleanTitle("Export PDF · PNG · PowerPoint"), { title: "Export PDF, PNG, PowerPoint" })
  assert.deepEqual(cleanTitle("Show years 2016–2025"), { title: "Show years 2016–2025" })
  assert.deepEqual(cleanTitle("Forward the sign-in routes."), { title: "Forward the sign-in routes" })
  assert.deepEqual(cleanTitle("fix(studio): distinguish connecting from offline"), {
    title: "Distinguish connecting from offline",
  })
  assert.match(cleanTitle("Use key sk-ant-api03-abcdefghijklmnopqrst").refused, /secret/)
  assert.match(cleanTitle("Store ghp_abcdefghijklmnopqrstuvwxyz0123").refused, /secret/)
  const namesFirm = (title) => /\bAcme Partners\b/.test(title)
  assert.match(cleanTitle("Draw slides like Acme Partners", namesFirm).refused, /firm/)
  assert.deepEqual(cleanTitle("Draw slides like Acme Partners"), { title: "Draw slides like Acme Partners" })
  assert.match(cleanTitle(" — .").refused, /no words/)
  assert.deepEqual(cleanTitle("Stop the commit 4acc95d3ec from landing"), {
    title: "Stop the commit 4acc95d3ec from landing",
  })
})

const release = {
  version: "0.0.2",
  date: "2026-12-12",
  through: "4acc95d3ec",
  groups: {
    people: [{ number: 12, title: "Show the version in the account menu" }],
    agents: [],
    selfHost: [{ number: 11, title: "Log the version when the API starts" }],
    fixes: [{ number: 10, title: "Fix a moved box losing its text" }],
  },
  internal: 3,
}
const first = {
  ...release,
  version: "0.0.1",
  date: "2026-12-10",
  groups: { people: [{ number: 1, title: "Start" }] },
  internal: 0,
}

test("a changelog reads back into the sections it was written from", () => {
  const text = renderChangelog([release, first])
  const read = parseChangelog(text)
  assert.equal(renderChangelog(read), text)
  assert.deepEqual(
    read.map(({ version, through, internal }) => [version, through, internal]),
    [
      ["0.0.2", "4acc95d3ec", 3],
      ["0.0.1", "4acc95d3ec", 0],
    ],
  )
  assert.match(text, /### For people who run AirDesign themselves\n\n- Log the version when the API starts \(\[#11\]/)
  assert.doesNotMatch(text, /### For agents/)
})

test("the first version reads as one paragraph of counts that points to the merged pull requests", () => {
  const summary = {
    version: "0.0.1",
    date: "2026-12-10",
    through: "4acc95d3ec",
    counts: { people: 1108, agents: 645, selfHost: 12, fixes: 56, internal: 851 },
  }
  const text = renderChangelog([release, summary])
  assert.equal(renderChangelog(parseChangelog(text)), text)
  assert.deepEqual(parseChangelog(text)[1].counts, summary.counts)
  assert.match(
    text,
    /\n## 0\.0\.1 \(2026-12-10\)\n\nEverything merged into main up to \[4acc95d3ec\]\([^)]+\), before the first public release: 1,108 changes for people, 645 for agents, 12 for people who run AirDesign themselves, 56 fixes and 851 changes to checks, tooling and tests\. Each one is a \[merged pull request\]\([^)]+\) in the repository\.\n$/,
  )
})

const repo = ({ version = "0.0.2", written = version, changelog = renderChangelog([release, first]) } = {}) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "changelog-"))
  fs.writeFileSync(path.join(root, "package.json"), `${JSON.stringify({ name: "airdesign", version }, null, 2)}\n`)
  fs.mkdirSync(path.join(root, "packages/catalog/src"), { recursive: true })
  fs.writeFileSync(
    path.join(root, "packages/catalog/src/product-version.ts"),
    `export const productVersion = "${written}"\n`,
  )
  if (changelog !== null) fs.writeFileSync(path.join(root, "CHANGELOG.md"), changelog)
  return root
}

test("the manifest, the changelog's top section and the version the app reports agree, and the file is as written", () => {
  assert.deepEqual(changelogFaults(repo()), [])
  assert.match(
    changelogFaults(repo({ version: "0.0.3", written: "0.0.3" })).join("\n"),
    /top section of CHANGELOG\.md is 0\.0\.2 but package\.json says 0\.0\.3/,
  )
  assert.match(changelogFaults(repo({ written: "0.0.1" })).join("\n"), /product-version\.ts does not say 0\.0\.2/)
  assert.match(changelogFaults(repo({ changelog: null })).join("\n"), /CHANGELOG\.md is missing/)
  const edited = renderChangelog([release, first])
    .replace("- Fix a moved box", "- Fixed a moved box")
    .replace("### Fixes\n\n", "### Fixes\n\nWe fixed many things.\n")
  assert.match(changelogFaults(repo({ changelog: edited })).join("\n"), /edited by hand/)
  const marked = renderChangelog([{ ...release, groups: { people: [{ number: 12, title: "Show it — now" }] } }, first])
  assert.match(
    changelogFaults(repo({ changelog: marked })).join("\n"),
    /#12 in CHANGELOG\.md is not the title pnpm release cleans/,
  )
})

test("the banned-marks check reads the changelog, and the committed changelog has no fault", () => {
  const root = path.resolve(import.meta.dirname, "../..")
  assert.equal(readsMarks("CHANGELOG.md"), true)
  assert.deepEqual(changelogFaults(root), [])
  const firstRelease = readChangelog(root).at(-1)
  assert.equal(firstRelease.version, "0.0.1")
  assert.ok(firstRelease.counts)
  assert.ok(renderChangelog([firstRelease]).split("\n").length < 20)
  assert.deepEqual(
    scanMarks(root).filter((fault) => fault.startsWith("CHANGELOG.md")),
    [],
  )
})
