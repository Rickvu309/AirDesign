import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import {
  featureFolder,
  featureIndexIsStale,
  featureList,
  indexFile,
  journeyFolder,
  wantedIndex,
  withFeatureList,
  writeFeatureIndex,
} from "./feature-index.mjs"

const page = (file, title, body = "") => ({ file, text: `# ${title}\n\n${body}\n` })

test("each page is one line: its title, then the journeys its text names, sorted by title", () => {
  const lines = featureList(
    [
      page("b.md", "beta page", "journey `one` and `two` run it, and `not-a-journey` does not count"),
      page("a.md", "Alpha page"),
    ],
    ["one", "two", "three"],
  )
  assert.deepEqual(lines, ["- [Alpha page](./a.md)", "- [beta page](./b.md): `one`, `two`"])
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
    fs.writeFileSync(path.join(root, featureFolder, "zoom.md"), "# Zoom\n")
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
