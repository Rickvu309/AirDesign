import { spawnSync } from "node:child_process"
import { readdirSync, readFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

export const issueTitle = "block proof failed on main"

const short = (sha) => sha.slice(0, 9)

export const rerunLine = ({ block, box }) => `pnpm prove --block ${block} --only "${box}"`

export const code = (text) => {
  const flat = String(text).replace(/\s+/g, " ").trim()
  const fence = "`".repeat(Math.max(0, ...[...flat.matchAll(/`+/g)].map((run) => run[0].length)) + 1)
  return `${fence} ${flat} ${fence}`
}

export const failingPairs = (results) =>
  results.flatMap(({ name, boxes }) =>
    boxes.filter((box) => box.status === "FAIL").map((box) => ({ block: name, box: box.box, evidence: box.evidence })),
  )

const judgePair = (pair, { again, earlier: atBefore }) => {
  const twice = again(pair)
  if (twice === "passes") return { ...pair, verdict: "flake", why: "it passes when the proof runs it again here" }
  if (twice !== "fails") return { ...pair, verdict: "unknown", why: "its second run here could not run" }
  const earlier = atBefore(pair)
  if (earlier === "fails")
    return { ...pair, verdict: "old", why: "it fails the same way at the commit before this push" }
  if (earlier === "passes")
    return { ...pair, verdict: "real", why: "it fails again here and passes at the commit before this push" }
  return { ...pair, verdict: "unknown", why: "its run at the commit before this push could not run" }
}

export const rerunLimit = 6

export const judgeProof = ({ failing, again, earlier }) => {
  const judged = failing.map((pair, at) =>
    at < rerunLimit
      ? judgePair(pair, { again, earlier })
      : { ...pair, verdict: "not rerun", why: `the bot reruns the first ${String(rerunLimit)} failures only` },
  )
  const has = (verdict) => judged.some((each) => each.verdict === verdict)
  const action = has("real") ? "revert" : has("unknown") ? "look" : has("old") ? "still-red" : "none"
  return { action, judged }
}

const pairLine = (each) =>
  `- ${code(`${each.block}, ${each.box}`)}: ${each.verdict}, ${each.why}. First fault: ${code(each.evidence)}. Rerun: ${code(rerunLine(each))}`

export const proofReport = ({ action, judged, sha, before, pull, runUrl }) => {
  const from = `${short(sha)}${pull === undefined ? "" : ` from pull request ${String(pull)}`}`
  const head = {
    revert: `The full block proof failed on main at ${from}, which pull request checks do not run. It passes at ${short(before)}, the commit before this push, so this push broke it. Revert it in a pull request with \`git revert --no-edit ${short(before)}..${short(sha)}\`, or fix forward.`,
    look: `The full block proof failed on main at ${from}, and the bot could not tell whether this push caused it. Rerun each line below at ${short(sha)} and at ${short(before)}.`,
    "still-red": `The full block proof is still red on main at ${from}. Each failure below also fails at ${short(before)}, so an earlier push caused it.`,
  }[action]
  return [head, "", ...judged.map(pairLine), "", runUrl].join("\n")
}

const openIssue = ({ gh, repository }) => {
  const listed = gh([
    "issue",
    "list",
    "--repo",
    repository,
    "--state",
    "open",
    "--author",
    "app/github-actions",
    "--search",
    `"${issueTitle}" in:title`,
    "--json",
    "number,title",
    "--jq",
    `map(select(.title == ${JSON.stringify(issueTitle)}))[0].number // empty`,
  ])
  if (listed.status !== 0) throw new Error(`could not list issues: ${listed.stderr}`)
  return listed.stdout.trim() || undefined
}

export const reportRed = ({ gh, repository, failing, again, earlier, sha, before, pull, runUrl, say }) => {
  const decision = judgeProof({ failing, again, earlier })
  for (const each of decision.judged) say(`${each.block} ${each.box}: ${each.verdict}, ${each.why}`)
  if (decision.action === "none") {
    say("every failure passed when run again here: a flake, so the bot posts nothing")
    return decision
  }
  const open = openIssue({ gh, repository })
  if (decision.action === "still-red" && open !== undefined) {
    say(`issue #${open} already names this failure`)
    return decision
  }
  const body = proofReport({ ...decision, sha, before, pull, runUrl })
  const posted =
    open === undefined
      ? gh(["issue", "create", "--repo", repository, "--title", issueTitle, "--body-file", "-"], body)
      : gh(["issue", "comment", open, "--repo", repository, "--body-file", "-"], body)
  if (posted.status !== 0) throw new Error(`could not post the block proof result: ${posted.stderr}`)
  say(`${open === undefined ? "opened" : `commented on issue #${open}`}:\n${body}`)
  return { ...decision, body }
}

export const reportGreen = ({ gh, repository, sha, runUrl, say }) => {
  const open = openIssue({ gh, repository })
  if (open === undefined) return say("no open block proof issue")
  const closed = gh([
    "issue",
    "close",
    open,
    "--repo",
    repository,
    "--comment",
    `The full block proof passed on main at ${short(sha)}. ${runUrl}`,
  ])
  if (closed.status !== 0) throw new Error(`could not close issue #${open}: ${closed.stderr}`)
  say(`closed issue #${open}`)
}

const withoutToken = (env) => Object.fromEntries(Object.entries(env).filter(([name]) => name !== "GH_TOKEN"))

const proveOne = (repo) => (pair) => {
  const ran = spawnSync(
    "node",
    [
      ".agents/skills/verify-airdesign/bin/verify-airdesign.mjs",
      "prove",
      "--block",
      pair.block,
      "--only",
      pair.box,
      "--base",
      "HEAD",
      "--json",
    ],
    { cwd: repo, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, env: withoutToken(process.env) },
  )
  try {
    const read = JSON.parse(ran.stdout.trim().split("\n").at(-1))
    return read.failed === 0 ? "passes" : "fails"
  } catch {
    process.stderr.write(ran.stderr ?? "")
    return "unclear"
  }
}

const latestResult = () => {
  const folder = path.join(os.homedir(), "tmp", "prove")
  const [last] = readdirSync(folder)
    .filter((name) => name.startsWith("block-"))
    .sort()
    .reverse()
  return JSON.parse(readFileSync(path.join(folder, last, "result.json"), "utf8"))
}

const shell = (command, args, input) => spawnSync(command, args, { encoding: "utf8", input })

const main = () => {
  const env = process.env
  const repository = env.GITHUB_REPOSITORY
  const runUrl = `${env.GITHUB_SERVER_URL}/${repository}/actions/runs/${env.GITHUB_RUN_ID}`
  const gh = (args, input) => shell("gh", args, input)
  const say = (line) => console.log(line)
  if (process.argv[2] === "green") return reportGreen({ gh, repository, sha: env.SHA, runUrl, say })
  const repo = process.cwd()
  const failing = failingPairs(latestResult().results)
  const pulls = gh(["api", `repos/${repository}/commits/${env.SHA}/pulls`, "--jq", ".[0].number // empty"])
  const pull = pulls.status === 0 && pulls.stdout.trim() !== "" ? Number(pulls.stdout.trim()) : undefined
  const tree = env.BEFORE_TREE
  return reportRed({
    gh,
    repository,
    failing,
    again: proveOne(repo),
    earlier: tree === undefined || tree === "" ? () => "unclear" : proveOne(tree),
    sha: env.SHA,
    before: env.BEFORE,
    pull,
    runUrl,
    say,
  })
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main()
