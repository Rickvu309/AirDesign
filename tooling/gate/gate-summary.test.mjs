import { stepRunner } from "../check/check.mjs"
import { failedCauses, failedSteps, failedTests } from "../shared/failed-tests.mjs"
import { same } from "../shared/same.mjs"
import { cappedLines, ciAlsoLine, gateEnd, notRunLine, rerunCommand } from "./gate-summary.mjs"

const text = (writes) => writes.map((write) => write.text).join("")
const lines = (writes) => text(writes).trimEnd().split("\n")
const proof = "the block proof on main after merge (run it here first: pnpm prove --block takeaways)"

const noise = (count) => Array.from({ length: count }, (_, index) => `noise ${index}`)

same("a short failure is kept whole, without colour", cappedLines("\u001b[31mexpected 1\u001b[0m\n"), ["expected 1"])

const long = noise(100)
const capped = cappedLines(long.join("\n"))
same(
  "a long step keeps the start, the end and a count of what it skipped",
  capped.includes("noise 0") && capped.includes("noise 99") && capped.some((line) => line.startsWith("… ")),
  true,
)
same("a long step stays near the cap", capped.length <= 42, true)

const buried = noise(100)
buried[60] = " FAIL  packages/document/src/a.test.ts > keeps order"
buried[61] = "AssertionError: expected 1 to be 2"
const kept = cappedLines(buried.join("\n")).join("\n")
same(
  "a failure buried in a long step is still named",
  failedTests(kept).map((test) => [test.file, test.name, test.error]),
  [["packages/document/src/a.test.ts", "keeps order", "AssertionError: expected 1 to be 2"]],
)
const typeErrors = noise(100)
typeErrors[70] = "src/a.ts(3,1): error TS2322: Type 'number' is not assignable to type 'string'."
const typeKept = `${cappedLines(typeErrors.join("\n")).join("\n")}\nfail typecheck 1.0s\n`
same(
  "a type error buried in a long step is still a cause",
  failedCauses(typeKept).map((cause) => cause.lines[0]),
  [typeErrors[70]],
)

same(
  "the rerun command quotes only words the shell would split",
  rerunCommand("nice", ["-n", "10", "node", "tooling/test-selection/selected-unit-tests.mjs", "2", "a.test.ts"], {
    AIRDESIGN_SPEC_CACHE: "/tmp/spec results",
  }),
  "AIRDESIGN_SPEC_CACHE='/tmp/spec results' nice -n 10 node tooling/test-selection/selected-unit-tests.mjs 2 a.test.ts",
)

const passingLine = ciAlsoLine({
  parts: ["scripts", "browser"],
  moreUnit: 1541,
  skipped: ["block-names-kept", "spec-drift", "dead-code (pnpm land runs pnpm dead-code --check before the push)"],
  blockProof: proof,
})
same("the ci line is one line", passingLine.includes("\n"), false)
same(
  "the ci line counts files, parts and checks, and keeps the proof command",
  passingLine,
  `CI will also run: 1541 more unit test files, 2 parts (scripts, browser), 2 checks, dead-code (pnpm land runs pnpm dead-code --check before the push), ${proof}`,
)
same("a quiet diff tells ci it has nothing more", ciAlsoLine({}), "CI will also run: nothing more")
same(
  "one of each stays singular",
  ciAlsoLine({ parts: ["scripts"], moreUnit: 1, skipped: ["block-names-kept"] }),
  "CI will also run: 1 more unit test file, 1 part (scripts), 1 check",
)
same(
  "a run of everything names why and does not list parts again",
  ciAlsoLine({ everything: true, because: "pnpm-lock.yaml changes how every part runs", moreUnit: 301 }),
  "CI will also run: every part, because pnpm-lock.yaml changes how every part runs, 301 more unit test files",
)

const journeys = ".agents/skills/verify-airdesign/journeys"
const states = ".agents/skills/verify-airdesign/look/states"
same(
  "edited specs, journeys and design states are counted with the command that runs them here",
  notRunLine([
    "tests/browser/home.spec.ts",
    "tests/browser/share.spec.ts",
    `${journeys}/deck-view.mjs`,
    `${states}/deck-view.mjs`,
    "tests/browser/grid-deck.ts",
    `${journeys}/parts/streamed-input.mjs`,
  ]),
  "The gate did not run the 2 browser specs, 1 journey, 1 design state this diff edits. Run them here: pnpm prove --only browser-tests,journeys,look",
)
same("a diff that edits none of them says nothing", notRunLine(["apps/web/src/index.css"]), undefined)

const passing = gateEnd({
  stamped: true,
  metricLine: "metric gate-duration  now 2.0  limit 60",
  ciLine: "CI will also run: nothing more",
  notRun: notRunLine(["tests/browser/home.spec.ts"]),
  tree: "abcdef1234567890",
  seen: [{ name: "format", status: 0, held: false, seconds: "0.4", output: "" }],
})
same(
  "a passing run leaves stderr empty",
  passing.filter((write) => write.stream === "error"),
  [],
)
same("a passing run ends on the verdict", lines(passing).slice(-5), [
  "metric gate-duration  now 2.0  limit 60",
  "CI will also run: nothing more",
  "The gate did not run the 1 browser spec this diff edits. Run them here: pnpm prove --only browser-tests,journeys,look",
  "Run pnpm sweep to list cleanup candidates.",
  "gate passed abcdef12: a commit with exactly these files may be pushed",
])

const typecheck = "src/a.ts(1,1): error TS2322: Type '1' is not assignable to type 'string'."
const unitOutput = [
  ...noise(80),
  " FAIL  packages/document/src/a.test.ts > keeps order",
  "AssertionError: expected 1 to be 2",
  ...noise(5),
].join("\n")
const failing = gateEnd({
  failed: ["typecheck", "unit-tests"],
  metricLine: "metric gate-duration  now 4.0  limit 60",
  ciLine: passingLine,
  seen: [
    {
      name: "typecheck",
      held: true,
      seconds: "1.5",
      output: typecheck,
      command: "pnpm",
      args: ["typecheck"],
      hint: "Run pnpm typecheck and fix the lines it names.",
    },
    {
      name: "unit-tests",
      held: true,
      seconds: "3.0",
      output: unitOutput,
      command: "nice",
      args: [
        "-n",
        "10",
        "node",
        "tooling/test-selection/selected-unit-tests.mjs",
        "2",
        "packages/document/src/a.test.ts",
      ],
    },
    { name: "format", held: false, status: 0, seconds: "0.2", output: "kept local" },
  ],
})
const failingText = text(failing)
same("a failing run ends on the failed steps", lines(failing).at(-1), "failed: typecheck, unit-tests")
same(
  "a failing run names the metric where other tools read it",
  failingText.includes("metric gate-duration  now 4.0  limit 60"),
  true,
)
same(
  "a failing run keeps each step's rerun command",
  [
    failingText.includes("rerun typecheck: pnpm typecheck"),
    failingText.includes(
      "rerun unit-tests: nice -n 10 node tooling/test-selection/selected-unit-tests.mjs 2 packages/document/src/a.test.ts",
    ),
    failingText.includes("Run pnpm typecheck and fix the lines it names."),
  ],
  [true, true, true],
)
same("a failing run does not repeat a step that passed", failingText.includes("kept local"), false)
same("parsers still read the failed steps", failedSteps(failingText), ["typecheck", "unit-tests"])
same(
  "parsers still read the failing test",
  failedTests(failingText).map((test) => [test.file, test.name]),
  [["packages/document/src/a.test.ts", "keeps order"]],
)
same(
  "parsers still read the line a rule step printed",
  failedCauses(failingText).find((cause) => cause.step === "typecheck")?.lines[0],
  typecheck,
)
same("the ci line is not repeated as a second paragraph", failingText.split(passingLine).length, 2)

const printed = []
const seen = []
const say = (chunk, stream) => printed.push([stream ?? "out", chunk])
const run = stepRunner({
  limitOf: () => undefined,
  say,
  onFinish: (step) => {
    const held = step.status !== 0
    seen.push({ ...step, held })
    if (held) return "hold"
  },
})
await run(["format", process.execPath, ["-e", "process.exit(0)"]])
await run(["format", process.execPath, ["-e", 'console.log("FORMAT-BODY"); process.exit(1)']])
const live = gateEnd({
  failed: ["format"],
  seen,
  metricLine: "metric gate-duration  now 1.0  limit 60",
  ciLine: "CI will also run: nothing more",
})
const shown = printed.map(([, chunk]) => chunk).join("")
const ended = text(live)
same("a passing step still prints one ok line as it finishes", /ok format [\d.]+s\n/.test(shown), true)
same("a failing step holds its output for the end", shown.includes("FORMAT-BODY"), false)
same(
  "the end prints that output, the rerun command and the verdict",
  [
    ended.includes("FORMAT-BODY"),
    /fail format [\d.]+s\n/.test(ended),
    ended.includes(
      `rerun format: ${rerunCommand(process.execPath, ["-e", 'console.log("FORMAT-BODY"); process.exit(1)'])}`,
    ),
    ended.trimEnd().endsWith("failed: format"),
  ],
  [true, true, true, true],
)
same("land can still name the failed step from a live run", failedSteps(ended), ["format"])

const scriptLines = (count, label) =>
  Array.from({ length: count }, (_, index) => `process.stdout.write(${JSON.stringify(`${label}-${index}\n`)})`).join(
    ";",
  )
const collect = async (options, script) => {
  const printed = []
  const run = stepRunner({ limitOf: () => undefined, say: (chunk) => printed.push(chunk), ...options })
  await run(["lint", process.execPath, ["-e", script]])
  return printed.join("")
}
const nine = scriptLines(9, "LINT")
const folded = await collect({ foldPass: true }, nine)
same("a long passing step folds to a count", /ok lint [\d.]+s, 9 lines of output\n/.test(folded), true)
same("a folded passing step drops its body", folded.includes("LINT-0"), false)
const eight = await collect({ foldPass: true }, scriptLines(8, "EDGE"))
same(
  "eight lines of a passing step stay in front of the ok line",
  eight.includes("EDGE-0") &&
    eight.includes("EDGE-7") &&
    /ok lint [\d.]+s\n/.test(eight) &&
    !eight.includes("lines of output"),
  true,
)
const short = await collect({ foldPass: true }, scriptLines(2, "SHORT"))
same(
  "a short passing body stays in front of the ok line",
  short.includes("SHORT-0") &&
    short.includes("SHORT-1") &&
    /ok lint [\d.]+s\n/.test(short) &&
    !short.includes("lines of output"),
  true,
)
const open = await collect({}, nine)
same(
  "the default runner still prints a long passing body",
  open.includes("LINT-8") && /ok lint [\d.]+s\n/.test(open) && !open.includes("lines of output"),
  true,
)
const failedFold = await collect({ foldPass: true }, `${nine};process.exit(1)`)
same(
  "a failing step still prints its body when long passes fold",
  failedFold.includes("LINT-0") && /fail lint [\d.]+s\n/.test(failedFold) && !failedFold.includes("lines of output"),
  true,
)

console.log("gate summary tests passed")
