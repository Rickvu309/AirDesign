const pullQuery = `query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){pullRequest(number:$number){state merged baseRefName headRefOid mergeCommit{oid} mergeable mergeStateStatus autoMergeRequest{enabledAt mergeMethod} commits(last:1){nodes{commit{statusCheckRollup{state contexts(first:100){nodes{__typename ... on CheckRun{databaseId name conclusion status isRequired(pullRequestNumber:$number) checkSuite{workflowRun{databaseId workflow{databaseId}}}} ... on StatusContext{context state isRequired(pullRequestNumber:$number)}}}}}}}} ref(qualifiedName:"refs/heads/main"){refUpdateRule{requiredStatusCheckContexts}}}}`

export const pullArgs = (repository, number) => {
  const [owner, name] = repository.split("/")
  return [
    "api",
    "graphql",
    "-F",
    `owner=${owner}`,
    "-F",
    `name=${name}`,
    "-F",
    `number=${number}`,
    "-f",
    `query=${pullQuery}`,
  ]
}

const passedConclusions = new Set(["SUCCESS", "SKIPPED", "NEUTRAL"])

const nameOf = (context) => (context.__typename === "CheckRun" ? context.name : context.context)

const newestPerName = (contexts) => {
  const newest = new Map()
  for (const context of contexts) {
    const name = nameOf(context)
    const held = newest.get(name)
    if (held === undefined || (context.databaseId ?? 0) >= (held.databaseId ?? 0)) newest.set(name, context)
  }
  return newest
}

const stateOf = (context) => {
  const run = context.__typename === "CheckRun"
  if (run ? context.status !== "COMPLETED" : ["PENDING", "EXPECTED"].includes(context.state)) return "running"
  return (run ? passedConclusions.has(context.conclusion) : context.state === "SUCCESS") ? "passed" : "failed"
}

const runOf = (context) => context.checkSuite?.workflowRun?.databaseId
const workflowOf = (context) => context.checkSuite?.workflowRun?.workflow?.databaseId

const replacedByNewerRun = (context, newest) =>
  runOf(context) !== undefined &&
  [...newest.values()].some(
    (other) =>
      stateOf(other) === "running" && workflowOf(other) === workflowOf(context) && runOf(other) > runOf(context),
  )

const split = (names, states) => ({
  passed: names.filter((name) => states.get(name) === "passed"),
  failed: names.filter((name) => states.get(name) === "failed"),
  running: names.filter((name) => states.get(name) === "running"),
})

const sortChecks = (contexts, requiredNames = []) => {
  const newest = newestPerName(contexts)
  const states = new Map()
  for (const [name, context] of newest) {
    const state = stateOf(context)
    states.set(name, state === "failed" && replacedByNewerRun(context, newest) ? "running" : state)
  }
  const required = new Set(requiredNames)
  for (const [name, context] of newest) if (context.isRequired === true) required.add(name)
  for (const name of required) if (!states.has(name)) states.set(name, "running")
  const names = [...states.keys()].sort()
  const runs = new Map()
  for (const context of newest.values())
    if (runOf(context) !== undefined) runs.set(runOf(context), { id: runOf(context), workflow: workflowOf(context) })
  const origins = {}
  for (const [name, context] of newest) origins[name] = { run: runOf(context), workflow: workflowOf(context) }
  return {
    runs: [...runs.values()],
    origins,
    checks: split(
      names.filter((name) => newest.has(name)),
      states,
    ),
    required: split(
      names.filter((name) => required.has(name)),
      states,
    ),
    advisory: split(
      names.filter((name) => !required.has(name)),
      states,
    ),
  }
}

export const parsePull = (text) => {
  const { pullRequest, ref } = JSON.parse(text).data.repository
  const rollup = pullRequest.commits.nodes[0]?.commit.statusCheckRollup
  return {
    state: pullRequest.state,
    merged: pullRequest.merged,
    base: pullRequest.baseRefName,
    head: pullRequest.headRefOid,
    mergeCommit: pullRequest.mergeCommit?.oid,
    mergeable: pullRequest.mergeable,
    mergeState: pullRequest.mergeStateStatus,
    armed: pullRequest.autoMergeRequest !== null,
    ...sortChecks(rollup?.contexts.nodes ?? [], ref?.refUpdateRule?.requiredStatusCheckContexts ?? []),
  }
}

export const requiredState = ({ required }) => {
  if (required.failed.length > 0) return "failed"
  if (required.running.length > 0) return "running"
  return required.passed.length > 0 ? "green" : "none"
}

export const queueLine = (pull) =>
  pull.armed
    ? "main has no merge queue, and auto-merge is armed, so GitHub would merge it without the recheck; land switches it off"
    : "main has no merge queue; land merges the head itself once ci passes and the recheck passes"

export const readPull = ({ read, repository, number }) => parsePull(read(pullArgs(repository, number)))

const checkCount = ({ checks }) => checks.passed.length + checks.running.length + checks.failed.length

export const awaitChecks = async ({
  read,
  repository,
  number,
  sleep,
  now,
  say,
  follow = true,
  intervalMs = 10000,
  limitMs = 180000,
}) => {
  const started = now()
  let told
  const tell = (line) => {
    if (line === told) return
    told = line
    say(line)
  }
  for (;;) {
    const state = readPull({ read, repository, number })
    if (state.merged || state.armed || checkCount(state) > 0) return { ok: true, state }
    if (now() - started >= limitMs) {
      const seconds = Math.round(limitMs / 1000)
      const consequence = follow ? "Land would have no ci run to follow. " : ""
      return {
        ok: false,
        state,
        message: `no check has started on the head of pull request ${number} after ${seconds} seconds. ${consequence}Look at: gh pr checks ${number}${follow ? ", then run pnpm land --watch" : ""}`,
      }
    }
    tell(
      !follow
        ? "waiting for a ci check to start on the head"
        : "waiting for a ci check to start on the head. main has no merge queue, so land arms no auto-merge: once ci passes it rechecks this head against the newest main and merges it itself",
    )
    await sleep(intervalMs)
  }
}
