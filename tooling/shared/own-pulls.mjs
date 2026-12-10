const fields =
  '[.[] | {number, url: .html_url, title, body, state: (if .merged_at != null then "MERGED" elif .state == "open" then "OPEN" else "CLOSED" end), headRefName: .head.ref, headRefOid: .head.sha, baseRefName: .base.ref, isCrossRepository: (.head.repo.full_name != .base.repo.full_name)}]'

export const ownPullsArgs = ({ repository, branch, state }) => [
  "api",
  `repos/${repository}/pulls?head=${encodeURIComponent(`${repository.split("/")[0]}:${branch}`)}&state=${state}&per_page=100`,
  "--jq",
  fields,
]

export const ownPulls = (listed) => JSON.parse(listed || "[]").filter((pull) => pull.isCrossRepository === false)
