import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fixtureGit } from "../shared/fixture-git.mjs"
import { test } from "node:test"
import { execFileSync } from "node:child_process"
import {
  featureFolder,
  orderPages,
  featureIndexIsStale,
  featureList,
  indexIsMissing,
  indexFile,
  journeyFolder,
  wantedIndex,
  withFeatureList,
  writeFeatureIndex,
} from "./feature-index.mjs"

const page = (file, title, body = "", after) => ({
  file,
  text: `# ${title}\n\n${after === undefined ? "" : `After: ${after}\n\n`}${body}\n`,
})

test("each page is one line: its title, then the journeys its text names, in the order the pages declare", () => {
  const lines = featureList(
    [
      page("b.md", "beta page", "journey `one` and `two` run it, and `not-a-journey` does not count", "a"),
      page("a.md", "Alpha page"),
    ],
    ["one", "two", "three"],
  )
  assert.deepEqual(lines, ["- [Alpha page](./a.md)", "- [beta page](./b.md): `one`, `two`"])
})

test("the pages follow the chain their After lines draw, and pages after the same page sort by title", () => {
  const pages = [
    page("last.md", "Last", "", "mid"),
    page("zeta.md", "Zeta", "", "first"),
    page("first.md", "First"),
    page("mid.md", "Mid", "", "first"),
  ]
  assert.deepEqual(
    orderPages(pages).map(({ file }) => file),
    ["first.md", "mid.md", "last.md", "zeta.md"],
  )
})

test("a page that starts a second chain, names a page that is gone or loops is refused with the fix", () => {
  assert.throws(
    () => orderPages([page("a.md", "A"), page("b.md", "B")]),
    /a\.md, b\.md declare no "After: <page>" line; only the first page may skip it/,
  )
  assert.throws(
    () => orderPages([page("a.md", "A"), page("b.md", "B", "", "gone")]),
    /b\.md comes after gone, which is not a feature page/,
  )
  assert.throws(
    () => orderPages([page("a.md", "A"), page("b.md", "B", "", "c"), page("c.md", "C", "", "b")]),
    /b\.md, c\.md follow each other in a circle/,
  )
})

test("a page without a title is refused", () => {
  assert.throws(() => featureList([{ file: "x.md", text: "no title\n" }], []), /has no "# title" line/)
})

test("only the list under the Features heading is replaced", () => {
  const head = "# Map\n\nRules stay.\n\n## Features\n\n- old\n"
  assert.equal(withFeatureList(head, ["- new"]), "# Map\n\nRules stay.\n\n## Features\n\n- new\n")
  assert.throws(() => withFeatureList("# Map\n", []), /no "## Features" heading/)
  assert.throws(() => withFeatureList("# Map\n\n### Features\n", []), /no "## Features" heading/)
})

const folder = () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "regen-features-"))
  fs.mkdirSync(path.join(root, featureFolder), { recursive: true })
  fs.mkdirSync(path.join(root, journeyFolder), { recursive: true })
  fs.writeFileSync(path.join(root, indexFile), "# Map\n\n## Features\n\n- stale\n")
  fs.writeFileSync(path.join(root, featureFolder, "grid.md"), "# Grid view\n\nJourney `grid-open` drives it.\n")
  fs.writeFileSync(path.join(root, journeyFolder, "grid-open.mjs"), "")
  fs.writeFileSync(path.join(root, journeyFolder, "grid-open.test.mjs"), "")
  return root
}

test("a new page appears in the index after one write, and a second write changes nothing", () => {
  const root = folder()
  try {
    assert.equal(featureIndexIsStale(root), true)
    assert.equal(writeFeatureIndex(root), true)
    assert.equal(
      fs.readFileSync(path.join(root, indexFile), "utf8"),
      "# Map\n\n## Features\n\n- [Grid view](./grid.md): `grid-open`\n",
    )
    assert.equal(featureIndexIsStale(root), false)
    assert.equal(writeFeatureIndex(root), false)
    fs.writeFileSync(path.join(root, featureFolder, "zoom.md"), "# Zoom\n\nAfter: grid\n")
    assert.match(wantedIndex(root), /- \[Zoom\]\(\.\/zoom\.md\)\n$/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("this repository's index is what its pages and journeys derive", () => {
  const root = path.resolve(import.meta.dirname, "../..")
  assert.equal(
    fs.readFileSync(path.join(root, indexFile), "utf8"),
    wantedIndex(root),
    "the feature index is stale. Fix: pnpm regen --only feature-index",
  )
})

const committed = () => {
  const root = folder()
  const git = (...args) =>
    execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", ...args], {
      cwd: root,
      stdio: "pipe",
      env: fixtureGit(),
    })
  git("init", "-q")
  git("add", ".")
  git("commit", "-q", "-m", "x")
  return root
}

test("a deleted index is stale, and one write brings it back from its committed copy with the list", () => {
  const root = committed()
  try {
    fs.rmSync(path.join(root, indexFile))
    assert.equal(indexIsMissing(root), true)
    assert.equal(featureIndexIsStale(root), true)
    assert.equal(writeFeatureIndex(root), true)
    assert.equal(indexIsMissing(root), false)
    assert.equal(
      fs.readFileSync(path.join(root, indexFile), "utf8"),
      "# Map\n\n## Features\n\n- [Grid view](./grid.md): `grid-open`\n",
    )
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("a deleted index with no committed copy says what to restore", () => {
  const root = folder()
  try {
    fs.rmSync(path.join(root, indexFile))
    assert.throws(() => writeFeatureIndex(root), /README\.md is missing and no commit holds a copy/)
  } finally {
    fs.rmSync(root, { recursive: true, force: true })
  }
})

test("every feature the hand-kept list named is in the index, in the order a person meets them", () => {
  const root = path.resolve(import.meta.dirname, "../..")
  const index = fs.readFileSync(path.join(root, indexFile), "utf8")
  const lines = index.split("\n").filter((line) => line.startsWith("- ["))
  assert.match(lines[0], /^- \[Start a deck and edit its text\]/)
  assert.match(lines.at(-1), /^- \[Run it yourself with no outside service\]/)
  assert.match(index, /- \[Slide commands and Present\]/)
  const at = (stem) => lines.findIndex((line) => line.includes(`(./${stem}.md)`))
  for (const [before, after] of [
    ["open-edit-save", "deck-list-trash"],
    ["navigate-zoom-pan", "move-resize"],
    ["design-panel", "slide-background"],
    ["slide-paint", "slide-size"],
    ["slide-size", "new-page"],
    ["aira-turn", "connected-agents"],
  ])
    assert.ok(at(before) >= 0 && at(before) < at(after), `${before} comes before ${after}`)
})

test("the undo page says calendar-undo undoes an agent's run, not a person's edit", () => {
  const root = path.resolve(import.meta.dirname, "../..")
  const text = fs.readFileSync(path.join(root, featureFolder, "person-undo.md"), "utf8")
  assert.match(text, /journey `calendar-undo` undoes and redoes an agent's calendar insert/)
})
