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
