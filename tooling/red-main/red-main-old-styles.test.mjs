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
import { sweepOnly } from "../test-selection/style-sweep.mjs"

const green = "1".repeat(40)
const culprit = "2".repeat(40)
const file = "packages/agent/src/block-sizes/state-wide.test.ts"
history.commits[green] = { title: "Hold the takeaways gap", files: [] }
history.commits[culprit] = {
  title: "Size the takeaways badge by its figure",
  files: ["packages/taste/src/blocks/state/takeaways/block.ts"],
}
const window = { commits: [green, culprit] }
const passesAtGreen = ({ at }) => ({ result: "passes", at })

const redIn = (id, name) => {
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
  return { runs, decision: decideIn({ ...window, runs }, culprit.slice(0, 7), new Set(), runs, passesAtGreen) }
}

const consulting = "consulting / wide > draws takeaways (number) without problems inside its room"
const oldStyle = redIn(51000000002, consulting)
same(
  "a unit test that fails on main only in an old style a pull request never sweeps is fixed forward, not reverted",
  [oldStyle.decision.action, oldStyle.decision.target, oldStyle.decision.judgment.verdict],
  ["fix-forward", culprit, "real"],
)

const house = redIn(51000000004, "house / wide > draws takeaways (number) without problems inside its room")
same(
  "the same failure in House, which the pull request ran, still reverts the commit",
  [house.decision.action, house.decision.target],
  ["revert", culprit],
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
    sweepOnly({ file, name }),
    expected,
  )
same(
  "a test outside the three style-matrix suites is never sweep-only",
  sweepOnly({ file: "packages/taste/src/part-drawing.test.ts", name: "technical / wide > draws gantt" }),
  false,
)

const forge = recorder(mainWith({ ...window, runs: oldStyle.runs }, oldStyle.runs))
said.length = 0
await redMainBot({
  repository,
  event: { id: 51000000002, event: "push", branch: "main", sha: culprit, conclusion: "failure" },
  io: { ...io(forge), rerun: passesAtGreen },
})
const notice = said.find((line) => line.includes("fix forward")) ?? ""
same(
  "the bot opens no revert for an old-style red",
  forge.calls.filter((call) => call.who === "owner" || call.args.includes("revert")).length,
  0,
)
for (const words of [
  culprit,
  `from #${culpritNumber}`,
  "only in old styles that a pull request does not sweep",
  "Deploy holds the last green commit until main is green",
  `Rerun the first failure alone: \`AIRDESIGN_STYLES=all node node_modules/vitest/vitest.mjs run ${file} -t 'consulting / wide > draws takeaways \\(number\\) without problems inside its room'\``,
])
  same(`the main-is-red notice says ${words}`, notice.includes(words), true)
