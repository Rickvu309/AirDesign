const fields =
  "[.workflow_runs[] | {id, event, status, conclusion, branch: .head_branch, head: .head_sha, createdAt: .created_at, repository: .repository.id, headRepository: .head_repository.id, pulls: [.pull_requests[]? | {number, base: .base.repo.id}]}]"

export const ciRunsArgs = ({ repository, query }) => [
  "api",
  `repos/${repository}/actions/workflows/ci.yml/runs?${query}`,
  "--jq",
  fields,
]

export const ownRuns = (listed) =>
  JSON.parse(listed || "[]").filter((run) => run.repository !== undefined && run.headRepository === run.repository)

export const ownRunsOn = ({ gh, repository, head }) => {
  const listed = gh(ciRunsArgs({ repository, query: `head_sha=${head}&event=pull_request&per_page=30` }))
  if (listed.status !== 0)
    return { why: `could not read the ci runs of ${head.slice(0, 8)}: ${(listed.stderr || listed.stdout).trim()}` }
  return {
    runs: ownRuns(listed.stdout)
      .filter((run) => run.head === head)
      .sort((left, right) => right.id - left.id),
  }
}

export const untrustedCi = (head, newest) =>
  newest === undefined
    ? `no ci run of ${head.slice(0, 8)} ran from a branch of this repository. A pull request from a fork runs its own copy of the workflows, so its checks prove nothing here. To land it, push its head to a branch of this repository and land that pull request: git push origin ${head}:refs/heads/<branch>`
    : `the newest ci run of ${head.slice(0, 8)} from a branch of this repository, run ${newest.id}, ${newest.conclusion ?? "has not finished"}, and a passing ci check from another run on this commit does not count. Push a fix, or wait for a run of this head here to pass`
