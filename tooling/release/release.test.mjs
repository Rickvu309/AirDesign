import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { changelogFaults, renderChangelog } from "./changelog.mjs"
import { mergedSince, nextSteps, notes, release, ReleaseRefusal } from "./release.mjs"

const first = {
  version: "0.0.1",
  date: "2026-12-10",
  through: "aaaaaaaaaa",
  groups: { people: [{ number: 1, title: "Start the editor" }] },
  internal: 2,
}

const repo = ({ version = "0.0.1", versions = [first] } = {}) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "release-"))
  fs.writeFileSync(
    path.join(root, "package.json"),
    `{\n  "name": "airdesign",\n  "version": "${version}",\n  "private": true\n}\n`,
  )
  fs.mkdirSync(path.join(root, "packages/catalog/src"), { recursive: true })
  fs.writeFileSync(
    path.join(root, "packages/catalog/src/product-version.ts"),
    `export const productVersion = "${version}"\n`,
  )
  if (versions.length > 0) fs.writeFileSync(path.join(root, "CHANGELOG.md"), renderChangelog(versions))
  return root
}

const snapshot = (root) =>
  ["package.json", "packages/catalog/src/product-version.ts", "CHANGELOG.md"].map((file) =>
    fs.existsSync(path.join(root, file)) ? fs.readFileSync(path.join(root, file), "utf8") : null,
  )

const git = ({ dirty = "", tags = [], onMain = true } = {}) => {
  const calls = []
  const run = (command, args) => {
    calls.push([command, ...args].join(" "))
    const line = args.join(" ")
    if (command !== "git") throw new Error(`no ${command} in this test`)
    if (line === "status --porcelain") return dirty
    if (line === "rev-parse HEAD") return "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"
    if (line.startsWith("rev-parse -q --verify refs/tags/")) {
      if (!tags.includes(line.slice("rev-parse -q --verify refs/tags/".length))) throw new Error("no tag")
      return "cccc"
    }
    if (line.startsWith("ls-remote")) return ""
    if (line === "merge-base --is-ancestor HEAD origin/main") {
      if (!onMain) throw new Error("not an ancestor")
      return ""
    }
    throw new Error(`unexpected git ${line}`)
  }
  return { run, calls }
}

const pulls = [
  { number: 3, title: "Show the version in the account menu", files: ["apps/web/src/decks/decks-shell.tsx"], body: "" },
  { number: 4, title: "Teach agents the figure block — again", files: ["packages/taste/files/guide.md"], body: "" },
  { number: 5, title: "Add a gate step", files: ["tooling/gate/gate.mjs"], body: "" },
]

const now = new Date("2026-12-11T20:00:00Z")

const refusedWith = (action, pattern) =>
  assert.throws(action, (error) => error instanceof ReleaseRefusal && pattern.test(error.message))

test("a patch bumps the version everywhere it is read and puts the new section on top, ICT dated", () => {
  const root = repo()
  const { run, calls } = git()
  const done = release({
    root,
    part: "patch",
    now,
    run,
    fetchPulls: ({ through, head }) => (through === "aaaaaaaaaa" && head.startsWith("bbbb") ? pulls : []),
  })
  assert.equal(done.next, "0.0.2")
  const [manifest, product, changelog] = snapshot(root)
  assert.equal(manifest, `{\n  "name": "airdesign",\n  "version": "0.0.2",\n  "private": true\n}\n`)
  assert.equal(product, 'export const productVersion = "0.0.2"\n')
  assert.match(
    changelog,
    /^# Changelog\n[\s\S]*\n## 0\.0\.2 \(2026-12-12\)\n\nEverything merged into main up to \[bbbbbbbbbb\]/,
  )
  assert.match(changelog, /### For agents\n\n- Teach agents the figure block, again \(\[#4\]/)
  assert.match(changelog, /Also 1 changes to checks, tooling and tests\.\n\n## 0\.0\.1/)
  assert.deepEqual(changelogFaults(root), [])
  assert.equal(
    calls.some((call) => /\bpush\b|release create|\btag v/.test(call)),
    false,
  )
  const steps = nextSteps(done)
  assert.match(
    steps,
    /^Wrote 0\.0\.2: For people: 1, For agents: 1, For people who run AirDesign themselves: 0, Fixes: 0, checks, tooling and tests: 1\./,
  )
  assert.match(steps, /git tag v0\.0\.2 "\$\(git log origin\/main -1 --format=%H -- CHANGELOG\.md\)"/)
  assert.match(steps, /gh release create v0\.0\.2 --verify-tag --latest --title "AirDesign 0\.0\.2"/)
  assert.match(notes(root, "0.0.2"), /^Everything merged into main up to/)
})

test("a minor bump resets the patch number", () => {
  const root = repo({ version: "0.0.7", versions: [{ ...first, version: "0.0.7" }] })
  assert.equal(release({ root, part: "minor", now, run: git().run, fetchPulls: () => pulls }).next, "0.1.0")
})

test("a second run, a dirty tree, an unknown part or nothing merged writes nothing", () => {
  const root = repo()
  release({ root, part: "patch", now, run: git().run, fetchPulls: () => pulls })
  const after = snapshot(root)
  refusedWith(
    () => release({ root, part: "patch", now, run: git({ dirty: " M CHANGELOG.md" }).run, fetchPulls: () => pulls }),
    /not committed/,
  )
  refusedWith(
    () => release({ root, part: "patch", now, run: git().run, fetchPulls: () => [] }),
    /nothing was merged into main since 0\.0\.2 at bbbbbbbbbb/,
  )
  refusedWith(
    () => release({ root, part: "major", now, run: git().run, fetchPulls: () => pulls }),
    /patch, or pnpm release minor/,
  )
  assert.deepEqual(snapshot(root), after)
})

test("a tag that exists for the next version, a changelog without the current version, or a head off main is refused", () => {
  const tagged = repo()
  refusedWith(
    () => release({ root: tagged, part: "patch", now, run: git({ tags: ["v0.0.2"] }).run, fetchPulls: () => pulls }),
    /v0\.0\.2 is already tagged/,
  )
  assert.equal(snapshot(tagged)[0].includes('"0.0.1"'), true)
  refusedWith(
    () => release({ root: repo({ versions: [] }), part: "patch", now, run: git().run, fetchPulls: () => pulls }),
    /has no section for 0\.0\.1/,
  )
  refusedWith(
    () => release({ root: repo({ version: "0.0.2" }), part: "patch", now, run: git().run, fetchPulls: () => pulls }),
    /has no section for 0\.0\.2/,
  )
  refusedWith(
    () => release({ root: repo(), part: "patch", now, run: git({ onMain: false }).run, fetchPulls: () => pulls }),
    /not on origin\/main/,
  )
})

test("a title shaped like a secret or naming a firm stops the release and names the pull request to retitle", () => {
  const root = repo()
  const before = snapshot(root)
  const leaky = [
    ...pulls,
    { number: 9, title: "Read the key sk-ant-api03-abcdefghijklmnopqrst", files: ["apps/api/src/a.ts"], body: "" },
  ]
  refusedWith(
    () => release({ root, part: "patch", now, run: git().run, fetchPulls: () => leaky }),
    /#9: it carries a string shaped like a secret\. Retitle it: gh pr edit 9/,
  )
  assert.deepEqual(snapshot(root), before)
})

test("merged pull requests are those whose merge commit lies after the last version and up to the head", () => {
  const run = (command, args) => {
    const line = args.join(" ")
    if (line === "rev-list aaaa..bbbb") return "bbbb\nb2b2"
    if (line === "show -s --format=%ct aaaa") return String(Date.parse("2026-12-10T05:00:00+07:00") / 1000)
    if (command === "gh") {
      assert.ok(line.includes("merged:>=2026-12-08"))
      return JSON.stringify([
        { number: 7, title: "Seven", body: "", mergeCommit: { oid: "b2b2" }, files: [{ path: "a" }] },
        { number: 8, title: "Eight", body: "", mergeCommit: { oid: "bbbb" }, files: [{ path: "b" }] },
        { number: 6, title: "Six", body: "", mergeCommit: { oid: "aaaa" }, files: [{ path: "c" }] },
      ])
    }
    throw new Error(`unexpected ${command} ${line}`)
  }
  assert.deepEqual(
    mergedSince({ run, through: "aaaa", head: "bbbb" }).map(({ number, files }) => [number, files]),
    [
      [8, ["b"]],
      [7, ["a"]],
    ],
  )
  assert.deepEqual(mergedSince({ run: () => "", through: "bbbb", head: "bbbb" }), [])
})

test("a gh that is not signed in, or a search at GitHub's cap, refuses instead of writing a short section", () => {
  const answer = (gh) => (command, args) => {
    const line = args.join(" ")
    if (line === "rev-list aaaa..bbbb") return "bbbb"
    if (line === "show -s --format=%ct aaaa") return "1765320000"
    if (command === "gh") return gh()
    throw new Error(`unexpected ${command} ${line}`)
  }
  const signedOut = answer(() => {
    throw Object.assign(new Error("Command failed"), {
      stderr: "To get started with GitHub CLI, please run:  gh auth login\n",
    })
  })
  refusedWith(() => mergedSince({ run: signedOut, through: "aaaa", head: "bbbb" }), /gh auth login and run it again/)
  const capped = answer(() =>
    JSON.stringify(
      Array.from({ length: 1000 }, (_, number) => ({
        number,
        title: "T",
        body: "",
        mergeCommit: { oid: "x" },
        files: [],
      })),
    ),
  )
  refusedWith(() => mergedSince({ run: capped, through: "aaaa", head: "bbbb" }), /at most 1000 pull requests/)
})

test("a firm the hook names stops the release", () => {
  const root = repo()
  refusedWith(
    () =>
      release({
        root,
        part: "patch",
        now,
        run: git().run,
        fetchPulls: () => pulls,
        namesFirm: (title) => title.includes("account menu"),
      }),
    /#3: it names a firm/,
  )
})
