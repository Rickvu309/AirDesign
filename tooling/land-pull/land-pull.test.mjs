import { awaitChecks, parsePull, pullArgs, queueLine } from "./land-pull.mjs"

const same = (what, actual, expected) => {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(`${what}\n${JSON.stringify(actual, null, 1)}\n${JSON.stringify(expected, null, 1)}`)
  }
}

const answer = ({ armed = false, state = "OPEN", merged = false, contexts = [] } = {}) =>
  JSON.stringify({
    data: {
      repository: {
        pullRequest: {
          number: 394,
          state,
          merged,
          baseRefName: "main",
          headRefOid: "d4e5f6a7b8c9",
          mergeable: "MERGEABLE",
          mergeStateStatus: "CLEAN",
          autoMergeRequest: armed ? { enabledAt: "2026-11-12T10:00:00Z", mergeMethod: "REBASE" } : null,
          commits: { nodes: [{ commit: { statusCheckRollup: { state: "SUCCESS", contexts: { nodes: contexts } } } }] },
        },
      },
    },
  })

const contexts = [
  { __typename: "CheckRun", name: "check (source)", conclusion: "SUCCESS", status: "COMPLETED" },
  { __typename: "CheckRun", name: "check (scripts)", conclusion: "FAILURE", status: "COMPLETED" },
  { __typename: "CheckRun", name: "check (pptx)", conclusion: null, status: "IN_PROGRESS" },
  { __typename: "CheckRun", name: "corpus", conclusion: "SKIPPED", status: "COMPLETED" },
  { __typename: "StatusContext", context: "legacy", state: "PENDING" },
]
const read = parsePull(answer({ contexts }))
same("checks are sorted into passed, failed and running", read.checks, {
  passed: ["check (source)", "corpus"],
  failed: ["check (scripts)"],
  running: ["check (pptx)", "legacy"],
})
const replaced = parsePull(
  answer({
    contexts: [
      { __typename: "CheckRun", databaseId: 11, name: "bar", conclusion: "CANCELLED", status: "COMPLETED" },
      { __typename: "CheckRun", databaseId: 12, name: "bar", conclusion: "SUCCESS", status: "COMPLETED" },
      { __typename: "CheckRun", databaseId: 13, name: "ci", conclusion: "SUCCESS", status: "COMPLETED" },
    ],
  }),
)
same("a cancelled check followed by a passing run of it reads as passed", replaced.checks, {
  passed: ["bar", "ci"],
  failed: [],
  running: [],
})
same(
  "a passing check followed by a newer cancelled run of it does not read as passed",
  parsePull(
    answer({
      contexts: [
        { __typename: "CheckRun", databaseId: 22, name: "bar", conclusion: "CANCELLED", status: "COMPLETED" },
        { __typename: "CheckRun", databaseId: 21, name: "bar", conclusion: "SUCCESS", status: "COMPLETED" },
      ],
    }),
  ).checks,
  { passed: [], failed: ["bar"], running: [] },
)
same(
  "a cancelled check with no newer run reads as failed",
  parsePull(
    answer({
      contexts: [{ __typename: "CheckRun", databaseId: 31, name: "bar", conclusion: "CANCELLED", status: "COMPLETED" }],
    }),
  ).checks,
  { passed: [], failed: ["bar"], running: [] },
)
same(
  "a cancelled check followed by a running run of it reads as running",
  parsePull(
    answer({
      contexts: [
        { __typename: "CheckRun", databaseId: 41, name: "bar", conclusion: "CANCELLED", status: "COMPLETED" },
        { __typename: "CheckRun", databaseId: 42, name: "bar", conclusion: null, status: "IN_PROGRESS" },
      ],
    }),
  ).checks,
  { passed: [], failed: [], running: ["bar"] },
)
same("a pull request with no auto-merge is not armed", read.armed, false)
same("the head and base are read", [read.head, read.base, read.mergeable], ["d4e5f6a7b8c9", "main", "MERGEABLE"])

const waiting = async ({ reads, limitMs = 60000 }) => {
  const said = []
  let at = 0
  let clock = 0
  const state = await awaitChecks({
    read: () => reads[Math.min(at++, reads.length - 1)],
    repository: "Rickvu309/AirDesign",
    number: 394,
    sleep: (ms) => {
      clock += ms
    },
    now: () => clock,
    say: (line) => said.push(line),
    intervalMs: 10000,
    limitMs,
  })
  return { state, said, reads: () => at, clock: () => clock }
}
const started = [{ __typename: "CheckRun", name: "check (source)", conclusion: null, status: "IN_PROGRESS" }]

const waitingLine =
  "waiting for a ci check to start on the head. main has no merge queue, so land arms no auto-merge: once ci passes it rechecks this head against the newest main and merges it itself"
const early = await waiting({ reads: [answer(), answer(), answer({ contexts: started })] })
same("it waits until a check is on the head", [early.state.ok, early.reads(), early.clock()], [true, 3, 20000])
same("and says it is waiting once", early.said, [waitingLine])

const repeatedWait = await waiting({ reads: [answer(), answer(), answer(), answer({ contexts: started })] })
same("the same waiting line again is not said", repeatedWait.said, [waitingLine])

const never = await waiting({ reads: [answer()] })
same("it gives up when no check appears", never.state.ok, false)
if (!never.state.message.includes("no check has started")) {
  throw new Error(`the wait does not say why it stopped: ${never.state.message}`)
}

const freeWait = await waiting({ reads: [answer(), answer({ contexts: started })] })
same("it says land arms nothing and merges the head itself", freeWait.said, [waitingLine])
same("the give-up message does not name the queue", never.state.message.includes("queue"), false)

same("an armed pull request needs no wait", (await waiting({ reads: [answer({ armed: true })] })).reads(), 1)
same(
  "the one query reads the required checks on main",
  pullArgs("Rickvu309/AirDesign", 394)
    .at(-1)
    .includes('ref(qualifiedName:"refs/heads/main"){refUpdateRule{requiredStatusCheckContexts}}'),
  true,
)
same(
  "the queue line says land merges the head itself",
  queueLine(parsePull(answer())),
  "main has no merge queue; land merges the head itself once ci passes and the recheck passes",
)
same(
  "an armed pull request is named as one GitHub would merge without the recheck",
  queueLine(parsePull(answer({ armed: true }))),
  "main has no merge queue, and auto-merge is armed, so GitHub would merge it without the recheck; land switches it off",
)
