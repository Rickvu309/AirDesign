import { fixture, ok, same } from "../land/land-harness.mjs"
import { premergeRecheck } from "./premerge-recheck.mjs"

const head = "cd01ecb4008ee708b931ee16449d9d9b0ba075b6"
const tested = "50ca910d1dda131fc5fe61552ba90caf6beafb3d"
const shortcuts = "2a7448aa0271ce393c841d8df510300c76b767d8"
const unrelated = "e05168b79e05168b79e05168b79e05168b79e051"

const shortcutsCommit = [
  `\u0001${shortcuts}\u0000Open a keyboard shortcuts panel with Ctrl+Shift+?, read from the gesture table`,
  "",
  "apps/web/src/copy/shortcut-copy.ts",
  "apps/web/src/editor/shortcuts-panel.tsx",
  "packages/render/src/gestures.ts",
  "",
].join("\n")
const unrelatedCommit = [
  `\u0001${unrelated}\u0000Keep the editor Saving until all pending edits land`,
  "",
  "apps/web/src/editor/save-status.ts",
  "",
].join("\n")

const ourRepository = 1442933337
const number = 970
const mainAt = { "2026-11-20T03:31:16Z": tested }

const replay = ({
  main = shortcuts,
  moved = shortcutsCommit,
  runs = [
    {
      id: 44668286213,
      event: "pull_request",
      branch: "t3/canvas-duplicate-layers-figma",
      head,
      createdAt: "2026-11-20T03:31:16Z",
      conclusion: "success",
      repository: ourRepository,
      headRepository: ourRepository,
      pulls: [{ number, base: ourRepository }],
    },
  ],
  conflicts = "",
  changed = "apps/web/src/editor/shortcuts-panel.tsx\n",
  gate = { status: 1, output: fixture("recheck-970-gate.log"), log: "/scratch/recheck/77e158c8b01b.log" },
} = {}) => {
  const log = []
  const gated = []
  let clock = 0
  const git = (command) => {
    log.push(`git ${command.join(" ")}`)
    const [name] = command
    if (name === "fetch") return ok()
    if (name === "rev-parse") return ok(`${main}\n`)
    if (name === "merge-base") return ok(`${tested}\n`)
    if (name === "log") return ok(command.at(-1) === `${tested}..${main}` ? moved : "")
    if (name === "merge-tree")
      return conflicts === ""
        ? ok("mergedtree\n")
        : { status: 1, stdout: `mergedtree\n${conflicts}\n\nCONFLICT\n`, stderr: "" }
    if (name === "commit-tree") return ok("recheck1111\n")
    if (name === "diff") return ok(changed)
    throw new Error(`unexpected git ${command.join(" ")}`)
  }
  const gh = (command) => {
    log.push(`gh ${command.join(" ")}`)
    if (command[1].includes("/actions/workflows/ci.yml/runs?head_sha=")) return ok(JSON.stringify(runs))
    const until = /\/commits\?sha=main&until=([^&]+)/.exec(command[1])?.[1]
    if (until !== undefined) return ok(`${mainAt[decodeURIComponent(until)] ?? main}\n`)
    throw new Error(`unexpected gh ${command.join(" ")}`)
  }
  const run = () =>
    premergeRecheck({
      git,
      gh,
      repository: "Rickvu309/AirDesign",
      head,
      number,
      gate: async (asked) => {
        gated.push(asked)
        clock += 64300
        return gate
      },
      now: () => clock,
    })
  return { log, gated, run }
}

const pr970 = replay()
const caught = await pr970.run()
same("the replay of pull request 970 on main 2a7448aa0 fails the recheck", caught.ok, false)
same("the gate runs once, on the merge of the head and the newest main, against that main", pr970.gated, [
  { commit: "recheck1111", main: shortcuts, verdicts: false, drawings: false },
])
same(
  "the merge is one commit on main holding the merged tree, so the gate's linear-branch rule judges it as a rebase",
  pr970.log.includes(`git commit-tree mergedtree -p ${shortcuts} -m Recheck ${head} on ${shortcuts}`),
  true,
)
same(
  "it names the steps the queue run 44669074586 failed",
  caught.lines.some((line) => line.includes("fails copy-in-tests, build")),
  true,
)
same(
  "it prints the type error main's ci would have hit",
  caught.lines.some((line) => line.includes("src/copy/shortcut-copy.ts(18,3): error TS2739")),
  true,
)
same(
  "it leaves out the gate's own planning notes",
  caught.lines.some((line) => /: gate: /.test(line)),
  false,
)
same(
  "it names the main commit it clashes with",
  caught.lines.some((line) => line.includes("2a7448aa Open a keyboard shortcuts panel")),
  true,
)
same(
  "it says the base ci tested and how far main moved",
  caught.lines.some((line) => line.includes("50ca910d") && line.includes("1 commit")),
  true,
)
same(
  "it says how long the recheck took",
  caught.lines.some((line) => line.includes("64 s")),
  true,
)
same(
  "it points at the full log",
  caught.lines.some((line) => line.includes("/scratch/recheck/77e158c8b01b.log")),
  true,
)

const twoMoved = replay({ moved: `${unrelatedCommit}${shortcutsCommit}` })
const narrowed = await twoMoved.run()
same(
  "of the commits main gained, only the one touching a file in the failure is named as the clash",
  [narrowed.lines.some((line) => line.includes("2a7448aa")), narrowed.lines.some((line) => line.includes("e05168b7"))],
  [true, false],
)

const still = replay({ main: tested, moved: "" })
const unmoved = await still.run()
same("when main has not moved past the base ci tested, there is nothing to recheck", unmoved.ok, true)
same("and no gate runs", still.gated, [])
same(
  "and it says so",
  unmoved.lines.some((line) => line.includes("has not moved")),
  true,
)

const green = replay({ gate: { status: 0, output: "ok lint 1s\n", log: "/scratch/recheck/x.log" } })
const passed = await green.run()
same("a head that merges cleanly with the newest main and passes the gate passes", passed.ok, true)
same(
  "and the line names the head, main and the time",
  passed.lines.some((line) => line.includes("cd01ecb4") && line.includes("2a7448aa") && line.includes("64 s")),
  true,
)

const clash = replay({ conflicts: "apps/web/src/copy/shortcut-copy.ts" })
const conflicted = await clash.run()
same("a head that conflicts with the newest main fails without a gate", [conflicted.ok, clash.gated.length], [false, 0])
same(
  "and names the file and the main commit that touched it",
  conflicted.lines.some((line) => line.includes("apps/web/src/copy/shortcut-copy.ts")) &&
    conflicted.lines.some((line) => line.includes("2a7448aa")),
  true,
)

const unknown = replay({
  runs: [
    {
      id: 44668286213,
      event: "pull_request",
      branch: "t3/canvas-duplicate-layers-figma",
      head,
      createdAt: "2026-11-20T03:31:16Z",
      conclusion: "success",
      repository: ourRepository,
      headRepository: ourRepository,
      pulls: [],
    },
  ],
})
await unknown.run()
same(
  "with this head's own run listed without its pull request, the merge base stands in for the tested base",
  unknown.log.some((line) => line.startsWith("git merge-base")),
  true,
)
same("and the recheck still runs", unknown.gated.length, 1)

const pinCommit = [
  `\u0001${shortcuts}\u0000Polish the map pin on the rollout map`,
  "",
  "packages/taste/files/variables/by-part/map-pin.json",
  "",
].join("\n")
const tastePull = "packages/taste/src/blocks/explain/edge-network/block.ts\n"
const passingGate = { status: 0, output: "ok lint 1s\n", log: "/scratch/recheck/x.log" }

const staled = replay({
  moved: pinCommit,
  changed: tastePull,
  gate: { ...passingGate, verdicts: { status: 1, counts: { failing: 96, ceiling: 0 } } },
})
const refused = await staled.run()
same(
  "a taste pull request meeting a taste change on main asks the gate for the verdict test",
  staled.gated[0].verdicts,
  true,
)
same("a failing verdict test refuses although the gate passed", refused.ok, false)
same(
  "the refusal names the count, the cause and the test file",
  refused.lines.some(
    (line) =>
      line.includes("96 failing verdict pairs") &&
      line.includes("main changed taste parts after CI") &&
      line.includes("packages/taste/src/verdict-ceiling.test.ts"),
  ),
  true,
)
same(
  "and names the taste commit main gained",
  refused.lines.some((line) => line.includes("Polish the map pin")),
  true,
)

const settled = replay({
  moved: pinCommit,
  changed: tastePull,
  gate: { ...passingGate, verdicts: { status: 0, counts: { failing: 0, ceiling: 0 } } },
})
same("a passing verdict test passes the recheck", (await settled.run()).ok, true)

const elsewhere = replay({ moved: pinCommit, changed: "apps/web/src/a.ts\n", gate: passingGate })
await elsewhere.run()
same("a pull request with no taste file does not ask for the verdict test", elsewhere.gated[0].verdicts, false)

const quiet = replay({ moved: shortcutsCommit, changed: tastePull, gate: passingGate })
await quiet.run()
same("a taste pull request does not ask for it when main gained no taste change", quiet.gated[0].verdicts, false)

const redrawn = replay({ moved: pinCommit, changed: tastePull, gate: { ...passingGate, drawings: 1 } })
const unlike = await redrawn.run()
same("a taste pull request meeting a taste change on main asks for every drawing", redrawn.gated[0].drawings, true)
same(
  "a drawing unlike its gold refuses although the gate passed, and says what to run",
  [unlike.ok, unlike.lines.some((line) => line.includes("run pnpm skiair:all and accept only"))],
  [false, true],
)
same(
  "and names the commit main gained",
  unlike.lines.some((line) => line.includes("Polish the map pin")),
  true,
)
same("a pull request with no drawn file does not ask for the drawings", elsewhere.gated[0].drawings, false)
same("nor does one whose main gained nothing drawn", quiet.gated[0].drawings, false)

const ownRun = {
  id: 44668286213,
  event: "pull_request",
  branch: "t3/canvas-duplicate-layers-figma",
  head,
  createdAt: "2026-11-20T03:31:16Z",
  conclusion: "success",
  repository: ourRepository,
  headRepository: ourRepository,
  pulls: [{ number, base: ourRepository }],
}
const after = { createdAt: "2026-11-21T09:00:00Z" }
const planted = [
  [
    "a fork's run awaiting approval",
    { ...ownRun, ...after, id: 1, conclusion: "action_required", headRepository: 99, pulls: [] },
  ],
  ["a fork's passing run", { ...ownRun, ...after, id: 2, headRepository: 99, pulls: [] }],
  [
    "a fork's run that names a pull request of the fork",
    { ...ownRun, ...after, id: 3, headRepository: 99, pulls: [{ number, base: 99 }] },
  ],
  [
    "a run of another pull request on this head",
    { ...ownRun, ...after, id: 4, pulls: [{ number: 971, base: ourRepository }] },
  ],
  ["a failed run of this pull request", { ...ownRun, ...after, id: 5, conclusion: "failure" }],
]
for (const [what, run] of planted) {
  const fooled = replay({ runs: [run, ownRun] })
  const checked = await fooled.run()
  same(
    `${what}, newer than main's newest commit, does not stand in for this pull request's ci: the recheck still runs`,
    [fooled.gated.length, checked.lines[0]?.includes("ci run 44668286213")],
    [1, true],
  )
}
const forkOnly = replay({ runs: [{ ...ownRun, ...after, id: 2, headRepository: 99, pulls: [] }] })
const refusedFork = await forkOnly.run()
same(
  "with only a fork's run on the head, nothing is gated or merged, and land says how a collaborator lands it",
  [
    refusedFork.ok,
    forkOnly.gated.length,
    refusedFork.lines[0]?.includes(`git push origin ${head}:refs/heads/<branch>`),
  ],
  [false, 0, true],
)
const overridden = replay({
  runs: [
    { ...ownRun, ...after, id: 44668286300, headRepository: 99, pulls: [] },
    { ...ownRun, id: 44668286250, conclusion: "failure" },
    ownRun,
  ],
})
const refusedOverride = await overridden.run()
same(
  "a fork's passing run after this head's own run failed does not make the head green: nothing is gated or merged",
  [refusedOverride.ok, overridden.gated.length, refusedOverride.lines[0]?.includes("run 44668286250, failure")],
  [false, 0, true],
)
