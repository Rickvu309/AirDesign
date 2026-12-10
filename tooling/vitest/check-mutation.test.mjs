import { execFileSync } from "node:child_process"
import fs from "node:fs"
import { parse } from "yaml"
import {
  addedRanges,
  changedLineBudget,
  changedSources,
  coveredFolders,
  fellReport,
  holdsNoCode,
  linkedPaths,
  plantedLines,
  raisedRecords,
  ratchetLines,
  ratchetVerdict,
  sampledRanges,
  scoreOf,
  strykerOptions,
  testsFor,
  totalLine,
} from "./check-mutation.mjs"
import { same } from "../shared/same.mjs"

same("a changed doom source is chosen", changedSources("M\tpackages/doom/src/model/hand-marks.ts\n"), [
  "packages/doom/src/model/hand-marks.ts",
])
same("an added live source is chosen", changedSources("A\tpackages/live/src/doom-queue.ts\n"), [
  "packages/live/src/doom-queue.ts",
])
same(
  "every chosen source keeps the order git gave",
  changedSources("M\tpackages/live/src/b.ts\nM\tpackages/doom/src/a.ts\n"),
  ["packages/live/src/b.ts", "packages/doom/src/a.ts"],
)
same("a package outside the core is not chosen", changedSources("M\tpackages/taste/src/block.ts\n"), [])
same("an api source is not chosen", changedSources("M\tapps/api/src/deck.ts\n"), [])
same("a deleted source is not chosen", changedSources("D\tpackages/doom/src/a.ts\n"), [])
same("a test is not chosen", changedSources("M\tpackages/doom/src/tests/a.test.ts\n"), [])
same("a declaration is not chosen", changedSources("M\tpackages/doom/src/types.d.ts\n"), [])
same("a testing helper is not chosen", changedSources("M\tpackages/doom/src/testing/fixtures.ts\n"), [])
same("a rule beside the code is not chosen", changedSources("M\tpackages/live/src/media.rule.md\n"), [])
same("a folder that only starts like the core is not chosen", changedSources("M\tpackages/doom-old/src/a.ts\n"), [])
same("no change chooses nothing", changedSources(""), [])
same(
  "every folder mutation covers exists, so a renamed package cannot leave it planting nothing",
  coveredFolders.filter((folder) => !fs.existsSync(folder)),
  [],
)

same(
  "the push to main scores every covered folder, so a path filter cannot skip one",
  coveredFolders.filter(
    (folder) =>
      !parse(fs.readFileSync(".github/workflows/mutation-score.yml", "utf8")).on.push.paths.includes(`${folder}/**`),
  ),
  [],
)

same("a file of re-exports holds no code", holdsNoCode('export * from "./a"\nexport type { B } from "./b"\n'), true)
same("a function holds code", holdsNoCode('export const timeoutMs = 30000\nexport * from "./a"\n'), false)

same(
  "the changed lines of each file become the ranges Stryker mutates, and a removal adds none",
  Object.fromEntries(
    addedRanges(
      [
        "+++ b/packages/doom/src/a.ts",
        "@@ -3 +3,2 @@",
        "+x",
        "+y",
        "@@ -9,2 +11,0 @@",
        "@@ -20 +20 @@",
        "+z",
        "+++ /dev/null",
        "@@ -1 +0,0 @@",
      ].join("\n"),
    ),
  ),
  { "packages/doom/src/a.ts": ["packages/doom/src/a.ts:3-4", "packages/doom/src/a.ts:20-20"] },
)

same(
  "a change within the line budget is mutated whole",
  sampledRanges(["packages/doom/src/a.ts:3-4", "packages/doom/src/b.ts:20-20"]),
  { ranges: ["packages/doom/src/a.ts:3-4", "packages/doom/src/b.ts:20-20"], lines: 3 },
)
const wide = sampledRanges([`packages/doom/src/a.ts:1-${changedLineBudget * 3}`, "packages/doom/src/b.ts:1-30"])
same(
  "a change past the line budget is mutated on that many lines, spread evenly over every file, so its run ends inside the job's time limit",
  [
    wide.lines,
    wide.kept,
    wide.ranges.length,
    wide.ranges[0],
    wide.ranges.some((range) => range.startsWith("packages/doom/src/b.ts:")),
  ],
  [changedLineBudget * 3 + 30, changedLineBudget, changedLineBudget, "packages/doom/src/a.ts:1-1", true],
)

same(
  "the tests are the selected ones in the file's own package; a model's replay lists its spec with git, which sees nothing in Stryker's sandbox",
  testsFor(
    ["packages/doom/src/model/a.ts"],
    { unitTests: ["apps/api/", "packages/doom/", "packages/taste/", "tests/"] },
    [
      "apps/api/src/a.test.ts",
      "packages/doom/src/tests/a.test.ts",
      "packages/taste/src/b.test.ts",
      "tests/heal-replay.test.ts",
      "tests/other.test.ts",
    ],
  ),
  ["packages/doom/src/tests/a.test.ts"],
)
same(
  "a change that runs every test still mutates under its own package's tests",
  testsFor(["packages/live/src/a.ts"], { unitTests: "all" }, [
    "packages/doom/src/a.test.ts",
    "packages/live/src/a.test.ts",
  ]),
  ["packages/live/src/a.test.ts"],
)

const at = (fileName, line, status, replacement = "false", end = 12) => ({
  fileName,
  status,
  replacement,
  mutatorName: "ConditionalExpression",
  location: { start: { line, column: 7 }, end: { line, column: end } },
})

same(
  "the score counts a timeout as caught and a mutant no test runs as missed",
  scoreOf([at("a.ts", 1, "Killed"), at("a.ts", 2, "Timeout"), at("a.ts", 3, "Survived"), at("a.ts", 4, "NoCoverage")]),
  50,
)
same("a broken mutant is left out of the score", scoreOf([at("a.ts", 1, "Killed"), at("a.ts", 2, "CompileError")]), 100)
same("no mutant has no score", scoreOf([]), undefined)
same(
  "the total counts each status and gives the score",
  totalLine([
    at("a.ts", 1, "Killed"),
    at("a.ts", 2, "Survived"),
    at("a.ts", 3, "NoCoverage"),
    at("a.ts", 4, "Timeout"),
    at("a.ts", 5, "RuntimeError"),
  ]),
  "mutants 5  killed 1  survived 1  no-coverage 1  timeout 1  errors 1  score 50%",
)
same(
  "no mutants total zero with no score",
  totalLine([]),
  "mutants 0  killed 0  survived 0  no-coverage 0  timeout 0  errors 0  score none",
)

const source = { "b.ts": "one\n  if (a < b) go()\n", "a.ts": "x\ny\nz\n  if (n > 0) go()\n" }
same(
  "each survivor is named by file and line with the change planted, so an agent can write the test that kills it",
  plantedLines(
    [at("b.ts", 2, "Survived", "a <= b"), at("a.ts", 4, "NoCoverage", "n >= 0"), at("a.ts", 4, "Killed", "true")],
    (file) => source[file],
  ),
  [
    "survived a.ts:4  n > 0 -> n >= 0  (no test in its own package runs this line; tests in other packages are not counted)",
    "survived b.ts:2  a < b -> a <= b",
  ],
)

same(
  "two survivors at one place are listed by the change planted, whatever order Stryker gave them",
  plantedLines([at("a.ts", 4, "Survived", "n >= 0"), at("a.ts", 4, "Survived", "false")], (file) => source[file]),
  ["survived a.ts:4  n > 0 -> false", "survived a.ts:4  n > 0 -> n >= 0"],
)

same(
  "the Stryker run never guesses its tests, never passes with none, runs a module-level mutant under every test, and gives a loaded runner 20 minutes for the first run of Doom's tests",
  (({ vitest, allowEmpty, ignoreStatic, dryRunTimeoutMinutes }) => ({
    related: vitest.related,
    allowEmpty,
    ignoreStatic,
    dryRunTimeoutMinutes,
  }))(strykerOptions({ mutate: [], configFile: "c", linked: [] })),
  { related: false, allowEmpty: false, ignoreStatic: false, dryRunTimeoutMinutes: 20 },
)

const metrics = {
  "mutation-score a.ts": { now: 80, goal: 100, better: "higher" },
  "mutation-score b.ts": { now: 60, goal: 100, better: "higher" },
}
same(
  "each changed file's score is read against its record",
  ratchetLines({ files: ["a.ts", "b.ts", "c.ts"], scores: { "a.ts": 75, "b.ts": 70, "c.ts": 40 }, metrics }).map(
    ({ below = false, line }) => [below, line],
  ),
  [
    [true, "a.ts: score 75% is below its record of 80%"],
    [false, "b.ts: score 70%, above its record of 60%. Raise it with pnpm check:mutation --record b.ts"],
    [false, "c.ts: score 40%, no record yet. Record it with pnpm check:mutation --record c.ts"],
  ],
)
same("no file below its record passes", ratchetVerdict({ below: [], headSurvivors: 9, baseSurvivors: 0 }).fails, false)
same(
  "a file below its record whose survivors only moved between files passes",
  ratchetVerdict({ below: ["a.ts"], headSurvivors: 4, baseSurvivors: 4 }).fails,
  false,
)
same(
  "a file below its record with more survivors than the parent fails main",
  ratchetVerdict({ below: ["a.ts"], headSurvivors: 5, baseSurvivors: 4 }),
  {
    fails: true,
    line: "a.ts fell below its record, and the changed files hold 5 surviving mutants against 4 on the parent. A test got weaker or new code came without one: write a test that kills each survivor listed above.",
  },
)
same("a record only goes up", raisedRecords(metrics, { "a.ts": 70, "b.ts": 65, "c.ts": 50, "d.ts": undefined }), {
  metrics: {
    ...metrics,
    "mutation-score b.ts": { now: 65, goal: 100, better: "higher" },
    "mutation-score c.ts": { now: 50, goal: 100, better: "higher" },
  },
  said: [
    "a.ts: score 70%, its record stays 80%",
    "b.ts: recorded 65%, was 60%",
    "c.ts: recorded 50%",
    "d.ts: no mutant to score, nothing recorded",
  ],
})

same(
  "every symlink git tracks is kept out of the sandbox Stryker copies, which cannot copy a linked folder",
  linkedPaths(
    "100644 1a2b 0\tAGENTS.md\n120000 3c4d 0\t.claude/skills/verify-airdesign\n160000 5e6f 0\tvendor/sub\n120000 7a8b 0\tdocs/link\n",
  ),
  ["/.claude/skills/verify-airdesign", "/docs/link"],
)
same(
  "the repo's linked skill folders are among them",
  linkedPaths(execFileSync("git", ["ls-files", "-s"], { encoding: "utf8" })).includes(
    "/.claude/skills/verify-airdesign",
  ),
  true,
)

same(
  "a fallen score's report names the file, its record, its new score, each survivor and the command that scores it again",
  fellReport({
    rows: ratchetLines({
      files: ["packages/doom/src/model/color.ts", "packages/doom/src/model/hand-marks.ts"],
      scores: { "packages/doom/src/model/color.ts": 80, "packages/doom/src/model/hand-marks.ts": 90 },
      metrics: {
        "mutation-score packages/doom/src/model/color.ts": { now: 91.6 },
        "mutation-score packages/doom/src/model/hand-marks.ts": { now: 86.9 },
      },
    }),
    verdict: { fails: true, line: "packages/doom/src/model/color.ts fell below its record" },
    survivors: ["survived packages/doom/src/model/color.ts:20  share <= 0.03928 -> false"],
    files: ["packages/doom/src/model/color.ts", "packages/doom/src/model/hand-marks.ts"],
  }),
  [
    "packages/doom/src/model/color.ts: score 80% is below its record of 91.6%",
    "packages/doom/src/model/color.ts fell below its record",
    "",
    "survived packages/doom/src/model/color.ts:20  share <= 0.03928 -> false",
    "",
    "Reproduce the score with: pnpm check:mutation packages/doom/src/model/color.ts packages/doom/src/model/hand-marks.ts",
  ],
)
