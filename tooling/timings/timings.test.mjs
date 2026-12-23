import assert from "node:assert/strict"
import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fixtureGit } from "../shared/fixture-git.mjs"
import { measuredName } from "./spec-seconds.mjs"
import { knowsMain } from "../gate/checked.mjs"
import { changedPaths, firstUnitTimings, foldTimings, timingRefusals, timingsCommand } from "./timings.mjs"

const pdfExport = [
  "apps/web/src/export/print-page.ts",
  "scripts/pdf-check.mjs",
  "tests/browser/export-pdf.spec.ts",
  "tests/browser/spec-seconds.json",
]
const [refusal, ...more] = timingRefusals(pdfExport)
assert.deepEqual(more, [], "PR 1463 at 0b38eaf changed one timing record")
assert.match(refusal, /^tests\/browser\/spec-seconds\.json changed beside other files\./, "the refusal names the file")
assert.ok(refusal.includes(`\`${timingsCommand}\``), "the refusal names the command that owns the file")
assert.ok(refusal.includes("git checkout origin/main -- tests/browser/spec-seconds.json"))
assert.equal(
  timingRefusals(["scripts/pdf-check.mjs", "tests/unit-seconds.json", "tests/journeys/journey-seconds.json"]).length,
  2,
  "each record changed beside other files is named",
)
assert.deepEqual(timingRefusals(pdfExport.slice(0, 3)), [], "a pull request that leaves the records alone passes")
assert.deepEqual(
  timingRefusals(["tests/browser/spec-seconds.json", "tests/unit-seconds.json", "tests/journeys/journey-seconds.json"]),
  [],
  "the pull request of pnpm timings changes only records, and passes",
)
assert.deepEqual(
  timingRefusals([
    "tests/unit-seconds.json",
    "tooling/test-selection/check-jobs.mjs",
    "tooling/timings/spec-seconds.mjs",
    "tooling/timings/timings.mjs",
  ]),
  [],
  "a change to the tooling that writes or reads the record may carry the record pnpm timings writes",
)
assert.equal(
  timingRefusals(["tests/unit-seconds.json", "tooling/timings/timings.mjs", "scripts/pdf-check.mjs"]).length,
  1,
  "but not beside any other file",
)

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "timings-"))
try {
  const write = (name, value) => {
    fs.mkdirSync(path.dirname(path.join(folder, name)), { recursive: true })
    fs.writeFileSync(path.join(folder, name), typeof value === "string" ? value : JSON.stringify(value))
  }
  write("tests/browser/kept.spec.ts", "")
  write("tests/browser/new.spec.ts", "")
  write("tests/browser/spec-seconds.json", {
    seconds: { "kept.spec.ts": 10, "gone.spec.ts": 3 },
  })
  write(measuredName("tests/browser/spec-seconds.json"), {
    seconds: { "kept.spec.ts": 12, "new.spec.ts": 5 },
  })
  write(".agents/skills/verify-airdesign/journeys/sign-in.mjs", "")
  write(".agents/skills/verify-airdesign/journeys/new-deck.mjs", "")
  const journeys = JSON.stringify({ "removed-journey": 4, "sign-in": 2 })
  write("tests/journeys/journey-seconds.json", journeys)
  write(measuredName("tests/journeys/journey-seconds.json"), { seconds: { "new-deck": 6, "sign-in": 2.5 } })
  write("tests/unit-seconds.json", JSON.stringify({ "a.test.ts": 1 }))

  assert.deepEqual(foldTimings(folder), [
    { record: "tests/browser/spec-seconds.json", changed: true },
    { record: "tests/journeys/journey-seconds.json", changed: true },
  ])
  const read = (name) => JSON.parse(fs.readFileSync(path.join(folder, name), "utf8"))
  assert.deepEqual(
    read("tests/browser/spec-seconds.json"),
    { seconds: { "kept.spec.ts": 10, "new.spec.ts": 5 } },
    "a spec within double keeps its record, a new one is added, a gone one leaves",
  )
  assert.deepEqual(
    read("tests/journeys/journey-seconds.json"),
    { "new-deck": 6, "sign-in": 2 },
    "a journey with no file leaves the record",
  )
  assert.equal(read("tests/unit-seconds.json")["a.test.ts"], 1, "a record with nothing measured stays")
  assert.ok(
    !fs.existsSync(path.join(folder, measuredName("tests/browser/spec-seconds.json"))),
    "folded measures are spent",
  )
  assert.deepEqual(foldTimings(folder), [], "a second fold finds nothing measured")
} finally {
  fs.rmSync(folder, { recursive: true, force: true })
}

const repos = fs.mkdtempSync(path.join(os.tmpdir(), "timings-base-"))
try {
  const git = (cwd, ...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: fixtureGit() })
  const origin = path.join(repos, "origin")
  const clone = path.join(repos, "clone")
  fs.mkdirSync(path.join(origin, "tests"), { recursive: true })
  git(origin, "init", "-q", "-b", "main")
  git(origin, "config", "user.email", "t@example.com")
  git(origin, "config", "user.name", "t")
  fs.writeFileSync(path.join(origin, "tests/unit-seconds.json"), "{}\n")
  git(origin, "add", "-A")
  git(origin, "commit", "-q", "-m", "start")
  git(repos, "clone", "-q", origin, clone)
  git(clone, "config", "user.email", "t@example.com")
  git(clone, "config", "user.name", "t")
  fs.writeFileSync(path.join(origin, "tests/unit-seconds.json"), '{ "a.test.ts": 1 }\n')
  git(origin, "commit", "-q", "-am", "the timing pull request lands")
  git(clone, "checkout", "-q", "-b", "work")
  git(clone, "pull", "-q", "--rebase", origin, "main")
  fs.writeFileSync(path.join(clone, "feature.ts"), "")
  git(clone, "add", "-A")
  git(clone, "commit", "-q", "-m", "feature")
  assert.ok(knowsMain(clone))
  assert.deepEqual(
    changedPaths(clone),
    ["feature.ts"],
    "a branch rebased past a landed record change is judged against the fetched main, not a stale origin/main",
  )
  const base = git(clone, "merge-base", "origin/main", "HEAD").trim()
  const record = "tests/unit-seconds.json"
  const added = "tests/new.test.ts"
  fs.writeFileSync(path.join(clone, added), "")
  fs.writeFileSync(path.join(clone, record), JSON.stringify({ "a.test.ts": 1, [added]: 215.1 }))
  git(clone, "add", "-A")
  const first = firstUnitTimings(clone, base)
  assert.deepEqual(first, { [added]: 215.1 })
  assert.deepEqual(timingRefusals(changedPaths(clone), first), [])

  fs.writeFileSync(path.join(clone, record), JSON.stringify({ "a.test.ts": 2, [added]: 215.1 }))
  assert.deepEqual(firstUnitTimings(clone, base), {}, "a changed existing timing still requires a timing-only PR")
  fs.writeFileSync(path.join(clone, record), JSON.stringify({ "a.test.ts": 1, "feature.ts": 215.1 }))
  assert.deepEqual(firstUnitTimings(clone, base), {}, "a production file cannot be timed as a new unit test")
  fs.writeFileSync(path.join(clone, record), JSON.stringify({ [added]: 215.1 }))
  assert.deepEqual(firstUnitTimings(clone, base), {}, "an accompanying record cannot drop an existing timing")
} finally {
  fs.rmSync(repos, { recursive: true, force: true })
}

console.log(
  "timings: local runs measure beside the records, pnpm timings folds them in, and a record changed beside other files is refused",
)

const moving = fs.mkdtempSync(path.join(os.tmpdir(), "timings-move-"))
try {
  const git = (cwd, ...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: fixtureGit() })
  const origin = path.join(moving, "origin")
  const clone = path.join(moving, "clone")
  const record = "tests/unit-seconds.json"
  const [from, to, kept] = ["tests/old/move.test.ts", "tests/new/move.test.ts", "tests/kept.test.ts"]
  fs.mkdirSync(path.join(origin, "tests/old"), { recursive: true })
  git(origin, "init", "-q", "-b", "main")
  fs.writeFileSync(path.join(origin, from), "export {}\n")
  fs.writeFileSync(path.join(origin, kept), "export {}\n")
  fs.writeFileSync(path.join(origin, record), JSON.stringify({ [from]: 4.2, [kept]: 1, "tests/old/fast.test.ts": 0 }))
  fs.writeFileSync(path.join(origin, "tests/old/fast.test.ts"), "export {}\n")
  git(origin, "add", "-A")
  git(origin, "-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-q", "-m", "start")
  git(moving, "clone", "-q", origin, clone)
  git(clone, "checkout", "-q", "-b", "move")
  fs.mkdirSync(path.join(clone, "tests/new"))
  git(clone, "mv", from, to)
  git(clone, "mv", "tests/old/fast.test.ts", "tests/new/fast.test.ts")
  const base = git(clone, "merge-base", "origin/main", "HEAD").trim()
  const write = (seconds) => {
    fs.writeFileSync(path.join(clone, record), JSON.stringify(seconds))
    git(clone, "add", "-A")
  }

  const fast = { "tests/new/fast.test.ts": 0 }
  write({ [to]: 4.2, [kept]: 1, ...fast })
  const moved = firstUnitTimings(clone, base)
  assert.deepEqual(
    moved,
    { [to]: 4.2, ...fast },
    "a moved test's key carrying its old seconds, even 0, is not a timing change",
  )
  assert.deepEqual(timingRefusals(changedPaths(clone, base), moved), [])

  write({ [to]: 9, [kept]: 1, ...fast })
  assert.deepEqual(firstUnitTimings(clone, base), {}, "a moved test's key with new seconds is a timing change")
  write({ [to]: 4.2, [kept]: 1, ...fast, "tests/new/other.test.ts": 4.2 })
  assert.deepEqual(firstUnitTimings(clone, base), {}, "an extra key beside the move is not a test's first timing")
  write({ [to]: 4.2, ...fast })
  assert.deepEqual(firstUnitTimings(clone, base), {}, "a move cannot also drop a timing whose test stays")
  git(clone, "rm", "-qf", "tests/new/fast.test.ts")
  fs.mkdirSync(path.join(clone, "tests/other"))
  fs.writeFileSync(
    path.join(clone, "tests/other/fast.test.ts"),
    "import { test } from 'vitest'\ntest('slow', () => {})\n",
  )
  write({ [to]: 4.2, [kept]: 1, "tests/other/fast.test.ts": 0 })
  assert.deepEqual(
    firstUnitTimings(clone, base),
    {},
    "a deleted test and an unrelated new one with its name are not a move, so the new one cannot take 0 seconds",
  )
  git(clone, "rm", "-qf", "tests/other/fast.test.ts")
  git(clone, "checkout", "-q", "HEAD", "--", "tests/old/fast.test.ts")
  git(clone, "mv", "tests/old/fast.test.ts", "tests/new/fast.test.ts")
  git(clone, "mv", to, from)
  write({ [to]: 4.2, [kept]: 1, ...fast })
  assert.deepEqual(firstUnitTimings(clone, base), {}, "a renamed key for a test that did not move is refused")
} finally {
  fs.rmSync(moving, { recursive: true, force: true })
}

const tiny = fs.mkdtempSync(path.join(os.tmpdir(), "timings-tiny-"))
try {
  const git = (cwd, ...args) =>
    execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], env: fixtureGit() })
  const origin = path.join(tiny, "origin")
  const clone = path.join(tiny, "clone")
  const record = "tests/unit-seconds.json"
  const put = (root, file, text) => {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
    fs.writeFileSync(path.join(root, file), text)
  }
  const library = Array.from({ length: 40 }, (_, at) => `export const part${at} = ${at}\n`).join("")
  const test = (from) => `import { part1 } from "${from}"\ntest("one", () => part1)\n`
  fs.mkdirSync(origin)
  git(origin, "init", "-q", "-b", "main")
  put(origin, "tests/old/lib.ts", library)
  put(origin, "tests/old/other.ts", library.replaceAll("part", "piece"))
  put(origin, "tests/old/tiny.test.ts", test("./lib"))
  put(origin, "tests/old/zero.test.ts", test("./other"))
  put(origin, record, JSON.stringify({ "tests/old/tiny.test.ts": 0.4, "tests/old/zero.test.ts": 0 }))
  git(origin, "add", "-A")
  git(origin, "-c", "user.email=t@example.com", "-c", "user.name=t", "commit", "-q", "-m", "start")
  git(tiny, "clone", "-q", origin, clone)
  git(clone, "checkout", "-q", "-b", "move")
  const base = git(clone, "merge-base", "origin/main", "HEAD").trim()
  const move = (tests) => {
    git(clone, "rm", "-qrf", "--ignore-unmatch", "tests/new")
    git(clone, "checkout", "-q", base, "--", "tests/old")
    fs.mkdirSync(path.join(clone, "tests/new/deep"), { recursive: true })
    git(clone, "mv", "tests/old/lib.ts", "tests/new/deep/lib.ts")
    git(clone, "rm", "-q", "tests/old/tiny.test.ts")
    for (const [file, text] of Object.entries(tests)) put(clone, file, text)
    git(clone, "add", "-A")
    assert.doesNotMatch(
      git(clone, "diff", "-M", "--name-status", base),
      /^R\d*\ttests\/old\/tiny/m,
      "git sees no rename of the tiny test",
    )
  }
  const write = (seconds) => {
    fs.writeFileSync(path.join(clone, record), JSON.stringify(seconds))
    git(clone, "add", "-A")
  }
  const keyed = { "tests/new/tiny.test.ts": 0.4, "tests/old/zero.test.ts": 0 }

  move({ "tests/new/tiny.test.ts": test("./deep/lib") })
  write(keyed)
  assert.deepEqual(
    firstUnitTimings(clone, base),
    { "tests/new/tiny.test.ts": 0.4 },
    "a tiny test equal to the deleted one once its rewritten import is followed keeps its key",
  )
  assert.deepEqual(timingRefusals(changedPaths(clone, base), firstUnitTimings(clone, base)), [])

  move({ "tests/new/tiny.test.ts": test("./deep/lib").replace("one", "two") })
  write(keyed)
  assert.deepEqual(firstUnitTimings(clone, base), {}, "a tiny moved test with any other edit is not paired")

  move({ "tests/new/tiny.test.ts": test("../old/other") })
  write(keyed)
  assert.deepEqual(
    firstUnitTimings(clone, base),
    {},
    "a new test whose import reaches a different module is not paired",
  )

  for (const reach of ["./deep/lib/index", "./deep/lib.json"]) {
    move({ "tests/new/tiny.test.ts": test(reach) })
    write(keyed)
    assert.deepEqual(
      firstUnitTimings(clone, base),
      {},
      `a new test whose import reaches ${reach}, not the moved module, is not paired`,
    )
  }

  move({ "tests/new/tiny.test.ts": test("./deep/lib"), "tests/new/zero.test.ts": test("../old/other") })
  write({ "tests/new/tiny.test.ts": 0.4, "tests/new/zero.test.ts": 0 })
  assert.deepEqual(firstUnitTimings(clone, base), {}, "a test that stays cannot hand its key to an equal copy of it")

  move({ "tests/new/tiny.test.ts": test("./deep/lib"), "tests/other/tiny.test.ts": test("../new/deep/lib") })
  write({ ...keyed, "tests/other/tiny.test.ts": 0.4 })
  assert.deepEqual(firstUnitTimings(clone, base), {}, "two equal new tests cannot both take one deleted test's key")

  move({ "tests/new/zero.test.ts": "import { test } from 'vitest'\ntest('slow', () => {})\n" })
  git(clone, "rm", "-q", "tests/old/zero.test.ts")
  write({ "tests/new/tiny.test.ts": 0.4, "tests/new/zero.test.ts": 0 })
  assert.deepEqual(
    firstUnitTimings(clone, base),
    {},
    "a deleted 0 s test still cannot hand its seconds to an unrelated new test",
  )
} finally {
  fs.rmSync(tiny, { recursive: true, force: true })
}
