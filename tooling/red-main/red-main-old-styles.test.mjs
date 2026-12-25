import {
  culpritNumber,
  decideIn,
  history,
  io,
  logs,
  mainWith,
  recorder,
  repository,
  said,
  same,
} from "./red-main-replay.mjs"
import { redMainBot } from "./red-main-revert.mjs"
import { sweepOnlyStyles } from "../test-selection/style-sweep.mjs"

const green = "1".repeat(40)
const culprit = "2".repeat(40)
const file = "packages/taste/src/block-style-switch/state.test.ts"
history.commits[green] = { title: "Hold the takeaways gap", files: [] }
history.commits[culprit] = {
  title: "Size the takeaways badge by its figure",
  files: ["packages/taste/src/blocks/state/takeaways/block.ts"],
}
const window = { commits: [green, culprit] }
const realAtCulprit = ({ at }) => ({ result: at === culprit ? "fails" : "passes", at })
const flakeAtCulprit = ({ at }) => ({ result: "passes", at })

const redIn = (id, name, rerun = realAtCulprit) => {
  logs[id] = [
    {
      name: "check (source 3/9)",
      log: [` FAIL  |unit| ${file} > ${name}`, "AssertionError: expected false to be true", "failed: unit-tests"].join(
        "\n",
      ),
    },
  ]
  const runs = [
    { id: id - 1, sha: green, status: "completed", conclusion: "success" },
    { id, sha: culprit, status: "completed", conclusion: "failure" },
  ]
  return { runs, decision: decideIn({ ...window, runs }, culprit.slice(0, 7), new Set(), runs, rerun) }
}

const consulting = "consulting / wide > draws takeaways (number) without problems inside its room"
const oldStyle = redIn(51000000002, consulting)
same(
  "a unit test that fails on main only in an old style a pull request never sweeps, and fails again at its own commit, is reverted",
  [oldStyle.decision.action, oldStyle.decision.target, oldStyle.decision.judgment.verdict],
  ["revert", culprit, "real"],
)

const flake = redIn(51000000006, consulting, flakeAtCulprit)
same(
  "the same old-style failure that passes when rerun at its own commit is a flake and reverts nothing",
  [flake.decision.action, flake.decision.judged[0].tests[0].verdict, flake.decision.judged[0].tests[0].flake],
  ["hold", "race", true],
)

const house = redIn(51000000004, "house / wide > draws takeaways (number) without problems inside its room")
same(
  "the same failure in House, which the pull request ran, still reverts the commit",
  [house.decision.action, house.decision.target],
  ["revert", culprit],
)
const houseName = "house / wide > draws takeaways (number) without problems inside its room"
const houseRuns = (id, rerun) => {
  const asked = []
  const { decision } = redIn(id, houseName, (each) => {
    asked.push(each.at)
    return rerun(each)
  })
  return [decision.action, asked]
}
same(
  "a unit failure that passes at the last green commit is a flake once it also passes three times at its own commit",
  houseRuns(51000000008, flakeAtCulprit),
  ["hold", [green, culprit, culprit, culprit]],
)
let tries = 0
same(
  "a fault that shows on the second of the three reruns at its own commit is still reverted",
  houseRuns(51000000010, ({ at }) => ({ result: at === culprit && ++tries === 2 ? "fails" : "passes", at })),
  ["revert", [green, culprit, culprit]],
)

for (const [name, expected] of [
  ["consulting/dense / standard > draws code-block (defaults) without problems", true],
  ["every kit piece draws clean on a 4:3 slide in every style and variant > kit/logo-strip in neutral dense", true],
  [
    "figure/default after a style or format switch > wide > matches fresh placement after switching from house to editorial",
    true,
  ],
  [
    "figure/default after a style or format switch > wide > matches fresh placement after midnight switches to midnight/briefing",
    false,
  ],
  ["dynamic-view/poster after a style or format switch", false],
  ["block before-and-after, house > block before-and-after in house", false],
])
  same(
    `${name} ${expected ? "fails only in the full sweep" : "fails on a pull request too"}`,
    sweepOnlyStyles({ file, name }).length > 0,
    expected,
  )
same(
  "a test outside the three style-matrix suites is never sweep-only",
  sweepOnlyStyles({ file: "packages/taste/src/part-drawing.test.ts", name: "technical / wide > draws gantt" }),
  [],
)

const forge = recorder(mainWith({ ...window, runs: oldStyle.runs }, oldStyle.runs))
said.length = 0
await redMainBot({
  repository,
  event: { id: 51000000002, event: "push", branch: "main", sha: culprit, conclusion: "failure" },
  io: { ...io(forge), rerun: realAtCulprit },
})
const created = forge.calls.find((call) => call.who === "owner" && call.args[0] === "pr" && call.args[1] === "create")
const committed = forge.calls.find((call) => call.who === "git" && call.args[0] === "commit")
const notice = said.find((line) => line.includes("to revert it")) ?? ""
const command = `AIRDESIGN_STYLES=all node node_modules/vitest/vitest.mjs run ${file} -t 'consulting / wide > draws takeaways \\(number\\) without problems inside its room'`
const sentence = `Its pull request ran House and Midnight and passed; this fault shows in Consulting: run \`${command}\` and \`pnpm test:all-styles ${file}\`, fix, and land again.`
same("the bot opens a revert pull request for an old-style red", created === undefined, false)
for (const [where, text] of [
  ["main-is-red notice", notice],
  ["revert pull request", created?.input ?? ""],
  ["revert commit message", committed?.input ?? ""],
])
  same(`the ${where} says what the pull request missed and how to land it again`, text.includes(sentence), true)
same("the main-is-red notice names the first red commit", notice.includes(culprit), true)
