import { expectAccepts, expectRejects } from "../../harness.js"

const rule = { "airdesign/no-pr-by-branch": "error" }
const message = "Find a pull request by its branch only through ownPullsArgs"
const file = "tooling/land/land.mjs"

expectRejects(
  "NV5: land's lookup before 3174 fails",
  file,
  'export const pulls = (gh, branch) => gh(["pr", "list", "--state", "open", "--head", branch, "--json", "number"])\n',
  rule,
  message,
)
expectRejects(
  "the short flag fails",
  file,
  'export const pulls = (gh, branch) => gh(["pr", "list", "-H", branch])\n',
  rule,
  message,
)
expectRejects(
  "an equals flag fails",
  file,
  'export const pulls = (gh, branch) => gh(["pr", "list", `--head=${branch}`])\n',
  rule,
  message,
)
expectRejects(
  "a concatenated equals flag fails",
  file,
  'export const pulls = (gh, branch) => gh(["pr", "list", "--head=" + branch])\n',
  rule,
  message,
)
expectRejects(
  "a search by head fails",
  file,
  'export const pulls = (gh, branch) => gh(["pr", "list", "--search", `head:${branch}`])\n',
  rule,
  message,
)
expectAccepts(
  "a jq filter that names head passes",
  file,
  'export const pulls = (gh) => gh(["pr", "list", "--json", "number,headRefName", "--jq", "{number, head: .headRefName}"])\n',
  rule,
)
expectRejects(
  "a shell string fails",
  "tooling/red-main/red-main-revert.mjs",
  "export const command = (branch) => `gh pr list --state all --head ${branch} --json number`\n",
  rule,
  message,
)
expectRejects(
  "a bare head query to gh api fails",
  file,
  'export const args = (repository, branch) => ["api", `repos/${repository}/pulls?state=all&head=${branch}`]\n',
  rule,
  message,
)
expectRejects(
  "a head query first fails",
  file,
  'export const args = (repository, branch) => ["api", `repos/${repository}/pulls?head=${branch}`]\n',
  rule,
  message,
)

expectAccepts(
  "the helper itself passes",
  "tooling/shared/own-pulls.mjs",
  'export const ownPullsArgs = ({ repository, branch }) => ["api", `repos/${repository}/pulls?head=${repository}:${branch}`]\n',
  rule,
)
expectAccepts(
  "creating a pull request from a branch passes",
  file,
  'export const create = (gh, branch) => gh(["pr", "create", "--base", "main", "--head", branch])\n',
  rule,
)
expectAccepts(
  "listing pull requests without a branch passes",
  file,
  'export const all = (gh) => gh(["pr", "list", "--state", "all", "--json", "number,isCrossRepository"])\n',
  rule,
)
expectAccepts(
  "a merged-pulls link passes",
  file,
  "export const link = (repository) => `https://github.com/${repository}/pulls?q=is%3Apr+is%3Amerged`\n",
  rule,
)
expectAccepts("a prove --head flag passes", file, 'export const valued = ["--base", "--head", "--pr"]\n', rule)
expectAccepts(
  "a test's fake GitHub passes",
  "tooling/land/land-harness.mjs",
  'export const fake = (command) => command[1]?.includes("/pulls?head=")\n',
  rule,
)
