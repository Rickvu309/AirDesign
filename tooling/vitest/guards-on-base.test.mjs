import { execFileSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { runner } from "../land-pull/land-git.mjs"
import { same } from "../shared/same.mjs"
import {
  excusesIn,
  guardsOnBase,
  helpersOf,
  judgeStorm,
  judgeVitest,
  nameStatus,
  planOf,
  sideOf,
  touchedLines,
  touchedTests,
} from "./guards-on-base.mjs"

same("a unit test is on the guard side", sideOf("packages/doom/src/tests/bound-back.test.ts"), "guard")
same("a storm rule is on the guard side", sideOf("tests/storm/rules.ts"), "guard")
same("a model is on the guard side", sideOf("specs/undo-back-look/UndoBackLook.tla"), "guard")
same("a test helper is on the guard side", sideOf("packages/doom/src/testing/placement-rules.ts"), "guard")
same("a pack budget is not product code", sideOf("packages/doom/src/history/pack.yml"), "guard")
same("doom source is product code", sideOf("packages/doom/src/history/invert.ts"), "product")
same("a tooling script is product code for its tests", sideOf("tooling/land/land.mjs"), "product")
same("the vitest setup stays as the change has it", sideOf("tooling/vitest/check-mutation.mjs"), "harness")

same("a copy reads as an added file", nameStatus("C75\ta.test.ts\tb.test.ts\n"), [
  { status: "A", from: "b.test.ts", file: "b.test.ts" },
])
same("a rename keeps both paths", nameStatus("R100\told/a.test.ts\tnew/a.test.ts\n"), [
  { status: "R", from: "old/a.test.ts", file: "new/a.test.ts" },
])

const diff = [
  "+++ b/moved.test.ts",
  "@@ -1 +1 @@",
  '-import { a } from "../a"',
  '+import { a } from "../../a"',
  "+++ b/edited.test.ts",
  "@@ -20,0 +21,2 @@",
  "+  expect(seed(98)).toBe(true)",
  "+",
  "@@ -40,3 +42,0 @@",
  "-  expect(gone).toBe(1)",
].join("\n")
same("an import-only hunk and a pure deletion touch no test", touchedLines(diff).get("moved.test.ts"), [])
same("an added assertion touches its lines", touchedLines(diff).get("edited.test.ts"), [[21, 22]])

same("a hunk inside the second test touches only it", touchedTests([5, 20, 40], [[21, 22]]), [20])
same("a hunk above every test touches them all", touchedTests([5, 20, 40], [[1, 2]]), [5, 20, 40])
same("a hunk in the last test reaches to the end of the file", touchedTests([5, 20, 40], [[90, 90]]), [40])

same(
  "an excuse names a file and a reason on one line of a commit",
  excusesIn("Move the seed\n\nNot a guard: tests/storm/storm.test.ts: checks storm catches its plants\n"),
  [{ file: "tests/storm/storm.test.ts", why: "checks storm catches its plants" }],
)

const changed = [
  { status: "M", from: "packages/doom/src/a.ts", file: "packages/doom/src/a.ts" },
  { status: "M", from: "specs/heal/Heal.tla", file: "specs/heal/Heal.tla" },
  { status: "M", from: "specs/other/covers.json", file: "specs/other/covers.json" },
]
same(
  "a changed model runs its unchanged replay, and a covers list alone runs nothing",
  planOf({
    changes: changed,
    touched: new Map(),
    unitTests: new Set(["tests/heal-replay.test.ts", "tests/other-replay.test.ts"]),
    replaysOf: (topic) => [`tests/${topic}-replay.test.ts`],
  }).tests.map((test) => test.file),
  ["tests/heal-replay.test.ts"],
)

const stormChanges = [
  { status: "M", file: "tests/storm/rules.ts" },
  { status: "A", file: "tests/storm/placed-of.ts" },
  { status: "M", file: "packages/doom/src/a.ts" },
]
same(
  "a test of a storm rule the change edits is a test of that rule",
  helpersOf(
    "tests/storm/placement.test.ts",
    'import { card } from "./deck.js"\nimport { strayChange } from "./rules.js"\n',
    stormChanges,
  ),
  ["tests/storm/rules.ts"],
)
same(
  "a test that also imports product code the change edits is judged as a guard",
  helpersOf(
    "packages/doom/src/b.test.ts",
    'import { a } from "./a.js"\nimport { rule } from "../../../tests/storm/rules.js"\n',
    stormChanges,
  ),
  [],
)

same(
  "a replay of a model whose view the change edits is still judged",
  helpersOf("tests/heal-replay.test.ts", 'import * as view from "../specs/heal/view.mjs"\n', [
    { status: "M", file: "specs/heal/view.mjs" },
  ]),
  [],
)

const result = (fields) => ({ testResults: [{ name: "/root/x.test.ts", status: "passed", message: "", ...fields }] })
same(
  "a test file that does not load on the base fails there",
  judgeVitest(
    { file: "x.test.ts", added: true, ranges: [] },
    result({ status: "failed", message: "SyntaxError: no export named heal\nat x", assertionResults: [] }),
  ),
  { verdict: "fails", why: "does not load there: SyntaxError: no export named heal" },
)
const cases = [
  { status: "failed", location: { line: 5 } },
  { status: "passed", location: { line: 20 } },
]
same(
  "a changed file is judged only by its changed tests, and a new one that passes is named",
  judgeVitest(
    { file: "x.test.ts", added: false, ranges: [[20, 22]] },
    result({ assertionResults: [...cases, { status: "passed", location: { line: 30 } }] }),
  ).verdict,
  "passes",
)
same(
  "an edit inside an existing test that passes there, such as new words in its data, is not judged",
  judgeVitest({ file: "x.test.ts", added: false, ranges: [[21, 22]] }, result({ assertionResults: cases })),
  {
    verdict: "unjudged",
    why: "its 1 changed tests pass there and none is new, so it is an edit of tests that already held",
  },
)
same(
  "a gold line between two tests blames neither",
  judgeVitest({ file: "x.test.ts", added: false, ranges: [[25, 25]] }, result({ assertionResults: cases })).verdict,
  "unjudged",
)
same(
  "an added file is judged by every test",
  judgeVitest({ file: "x.test.ts", added: true, ranges: [] }, result({ assertionResults: cases })).verdict,
  "fails",
)
same(
  "a vitest run that hit its limit blames nobody",
  judgeVitest(
    { file: "x.test.ts", added: true, ranges: [] },
    { testResults: [{ name: "/x.test.ts", unjudged: "vitest ran past 1 s on the base, so it is not blamed" }] },
  ).verdict,
  "unjudged",
)
same(
  "storm that breaks on the base names the first failure",
  judgeStorm({ status: 1, output: "volume\nfail undo-restores blocks seed 4 step 9: x\n", timedOut: false }, 1).why,
  "storm breaks there: fail undo-restores blocks seed 4 step 9: x",
)
same(
  "storm that cannot start is not judged",
  judgeStorm({ status: 2, output: "", timedOut: false }, 1).verdict,
  "unjudged",
)

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "guards-on-base-test-"))
const git = runner("git", scratch)
const write = (file, text) => {
  fs.mkdirSync(path.dirname(path.join(scratch, file)), { recursive: true })
  fs.writeFileSync(path.join(scratch, file), text)
}
const commit = (message) => {
  execFileSync("git", ["add", "-A"], { cwd: scratch })
  execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", message], { cwd: scratch })
}
const check = async (limits) => {
  const lines = []
  const code = await guardsOnBase({ git, base: "base", folder: scratch, say: (line) => lines.push(line), limits })
  return { code, text: lines.join("\n") }
}
const assertion = (call, value) =>
  `import { sum } from "./sum.mjs"\nif (${call} !== ${value}) { console.error("${call} is", ${call}); process.exit(1) }\n`

try {
  execFileSync("git", ["init", "-q", "-b", "main"], { cwd: scratch })
  write("tooling/demo/sum.mjs", "export const sum = (a, b) => a - b\n")
  write("tooling/demo/old.test.mjs", assertion("sum(3, 0)", 3))
  commit("base")
  execFileSync("git", ["tag", "base"], { cwd: scratch })

  execFileSync("git", ["switch", "-qc", "only-tests"], { cwd: scratch })
  write("tooling/demo/more.test.mjs", assertion("sum(5, 0)", 5))
  commit("Add a test")
  const onlyTests = await check()
  same("a change of tests alone passes", onlyTests.code, 0)
  same(
    "a change of tests alone says why nothing is compared",
    onlyTests.text,
    "guards-on-base: this change edits tests and no product code, so each of its 1 test files checks behaviour that already held. Nothing is compared with the base.",
  )

  execFileSync("git", ["switch", "-qc", "moved", "base"], { cwd: scratch })
  execFileSync("git", ["mv", "tooling/demo/old.test.mjs", "tooling/demo/kept.test.mjs"], { cwd: scratch })
  write("tooling/demo/sum.mjs", "export const sum = (a, b) => a + b\n")
  write("tooling/demo/sum.test.mjs", assertion("sum(2, 2)", 4))
  commit("Add, and move a test")
  const moved = await check()
  same("a moved test is never reported", moved.text.includes("kept.test.mjs"), false)
  same("an honest test with a fix passes", moved.code, 0)

  execFileSync("git", ["switch", "-qc", "fix", "base"], { cwd: scratch })
  write("tooling/demo/sum.mjs", "export const sum = (a, b) => a + b\n")
  write("tooling/demo/sum.test.mjs", assertion("sum(2, 2)", 4))
  write("tooling/demo/zero.test.mjs", assertion("sum(2, 0)", 2))
  commit("Add a and b")
  const fix = await check()
  const annotated = []
  await guardsOnBase({ git, base: "base", folder: scratch, say: (line) => annotated.push(line), annotate: true })
  same(
    "on CI each test that passes on the base is an error the job log and the diff show",
    annotated.filter((line) => line.startsWith("::error")),
    [
      "::error file=tooling/demo/zero.test.mjs,title=passes on base::PASSES ON BASE tooling/demo/zero.test.mjs: it passes there",
    ],
  )
  same("a test that passes on the base fails the check", fix.code, 1)
  same(
    "only the test that passes on the base is named",
    fix.text.split("\n").filter((line) => line.startsWith("PASSES ON BASE")),
    [
      `PASSES ON BASE tooling/demo/zero.test.mjs: it passes there. This test passes without the change it came with: make it fail on ${execFileSync("git", ["rev-parse", "base"], { cwd: scratch, encoding: "utf8" }).slice(0, 10)}, or add the line "Not a guard: tooling/demo/zero.test.mjs: <why>" to a commit message`,
    ],
  )
  same("the honest test is shown failing there", fix.text.includes("fails on base  tooling/demo/sum.test.mjs"), true)
  same(
    "the change is back in place afterwards",
    fs.readFileSync(path.join(scratch, "tooling/demo/sum.mjs"), "utf8"),
    "export const sum = (a, b) => a + b\n",
  )
  same("the worktree is clean afterwards", git(["status", "--porcelain"]).stdout, "")

  write("tooling/demo/note.md", "x\n")
  commit("Say why\n\nNot a guard: tooling/demo/zero.test.mjs: characterises a sum with zero, which already held")
  const excused = await check()
  same("an excused test passes the check", excused.code, 0)
  same(
    "the excuse is printed for the reviewer",
    excused.text.includes(
      "excused        tooling/demo/zero.test.mjs: characterises a sum with zero, which already held",
    ),
    true,
  )

  execFileSync("git", ["switch", "-qc", "slow", "base"], { cwd: scratch })
  write("tooling/demo/sum.mjs", "export const sum = (a, b) => a + b\n")
  write(
    "tooling/demo/slow.test.mjs",
    `import { sum } from "./sum.mjs"\nif (sum(1, 1) !== 2) await new Promise((resolve) => setTimeout(resolve, 60000))\n`,
  )
  commit("Add a slow test")
  const started = Date.now()
  const slow = await check({ vitest: 1, storm: 1, script: 1 })
  same("a test that hangs on the base is stopped at its limit", Date.now() - started < 15000, true)
  same("a test that hangs on the base is not blamed", slow.code, 0)
  same(
    "a test that hangs on the base says so",
    slow.text.includes("not judged     tooling/demo/slow.test.mjs: it ran past 1 s on the base, so it is not blamed"),
    true,
  )

  execFileSync("git", ["switch", "-qc", "helper", "base"], { cwd: scratch })
  write("tooling/demo/sum.mjs", "export const sum = (a, b) => a + b\n")
  write("tooling/demo/fixtures/two.mjs", "export const two = 2\n")
  write("tooling/demo/two.test.mjs", 'import { two } from "./fixtures/two.mjs"\nif (two !== 2) process.exit(1)\n')
  commit("Add a fixture and its test")
  const helper = await check()
  same("a test of a helper the change adds is not blamed", helper.code, 0)
  same(
    "a test of a helper the change adds says what it tests",
    helper.text.includes(
      "not judged     tooling/demo/two.test.mjs: it tests tooling/demo/fixtures/two.mjs, which this change adds or edits",
    ),
    true,
  )

  const spent = await check({ vitest: 1, storm: 1, script: 1, total: 0 })
  same("a check out of its time in all blames nobody", spent.code, 0)
  same("a check out of its time in all says so", spent.text.includes("ran past its 0 s in all"), true)

  write("tooling/demo/sum.mjs", "export const sum = (a, b) => b + a\n")
  const dirty = await check()
  same("a dirty worktree is refused before anything is swapped", dirty.code, 2)
} finally {
  fs.rmSync(scratch, { recursive: true, force: true })
}
