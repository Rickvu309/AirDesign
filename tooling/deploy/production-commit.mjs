import path from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { fileURLToPath } from "node:url"
import { versionLabel, versionOf } from "./deploy-commit.mjs"
import { ict, readPlatform } from "./platform-deploy.mjs"
import { checkLiveCommit, fetched, liveCommitOf, runGit } from "./smoke.mjs"

const askEvery = 20_000
const askFor = 15 * 60_000
const hex = /^[0-9a-f]{40}$/

const served = (label, live, wanted) => `${label} serves ${live.slice(0, 12)}, which contains ${wanted.slice(0, 12)}`
const apiLabel = "production API"

const behind = ({ git, label, live, wanted }) => {
  if (live === undefined) return `${label} answers no commit`
  const counted = git(["rev-list", "--count", `${live}..${wanted}`])
  const count = Number(counted.stdout?.trim())
  return counted.status === 0 && count > 0
    ? `${label} still serves ${live.slice(0, 12)}, ${count} ${count === 1 ? "commit" : "commits"} older than ${wanted.slice(0, 12)}`
    : `${label} still serves ${live.slice(0, 12)}, which does not contain ${wanted.slice(0, 12)}`
}

const platformSays = ({ state, at }, wanted) => {
  const short = wanted.slice(0, 12)
  if (state === "failure" || state === "error")
    return `the platform's deployment record for ${short} says ${state}${at ? ` at ${ict(at)}` : ""}, so the API keeps its older commit until a later deploy succeeds`
  if (state === "success") return `the platform's deployment record for ${short} says success`
  if (state === "pending") return `the platform's deployment of ${short} has no verdict yet`
  return `the platform has no deployment record for ${short}`
}

const gaveUp = ({ git, waiting, ready, wanted, platform }) => {
  const lines = [
    `After ${askFor / 60_000} minutes: ${waiting.map((target) => behind({ git, ...target, wanted })).join("; ")}`,
  ]
  if (ready.length > 0)
    lines.push(
      `${ready.map((target) => `the ${target.label} already serves ${target.live.slice(0, 12)}`).join(" and ")}, ahead of the ${waiting.map((target) => target.label).join(" and ")}`,
    )
  if (waiting.some((target) => target.label === apiLabel)) lines.push(platformSays(platform(wanted), wanted))
  return `${lines.join("; ")}.`
}

export async function deployedCommit({
  origin,
  origins,
  wanted,
  read = fetched,
  git = runGit,
  wait = sleep,
  now = Date.now,
  platform = (sha) => readPlatform({ sha }),
}) {
  const targets = origins ?? [{ origin, label: apiLabel }]
  const until = now() + askFor
  for (;;) {
    const ready = []
    const waiting = []
    for (const target of targets) {
      const live = liveCommitOf(await read(`${target.origin}/version`))
      if (live !== undefined && live !== wanted) git(["fetch", "--quiet", "origin", "main"])
      if (live !== undefined && checkLiveCommit({ git, live, settled: wanted }).ok)
        ready.push({ label: target.label, live })
      else waiting.push({ label: target.label, live })
    }
    if (waiting.length === 0)
      return { ok: true, line: ready.map((target) => served(target.label, target.live, wanted)).join("; ") }
    if (now() >= until) return { ok: false, line: gaveUp({ git, waiting, ready, wanted, platform }) }
    await wait(askEvery)
  }
}

export function parseWait(argv) {
  if (argv.length === 2 && argv[0] && !hex.test(argv[0]) && hex.test(argv[1] ?? "")) {
    return { wanted: argv[1], targets: [{ origin: argv[0].replace(/\/+$/, ""), label: apiLabel }] }
  }
  if (argv.length >= 2 && hex.test(argv[0] ?? "") && argv.slice(1).every((name) => versionOf[name] !== undefined)) {
    return {
      wanted: argv[0],
      targets: argv.slice(1).map((name) => ({ origin: versionOf[name], label: versionLabel[name] })),
    }
  }
  return undefined
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const parsed = parseWait(process.argv.slice(2))
  if (parsed === undefined) {
    console.log("usage: node tooling/deploy/production-commit.mjs <api origin> <40-character commit>")
    console.log("   or: node tooling/deploy/production-commit.mjs <40-character commit> site|web|api ...")
    process.exit(1)
  }
  const result = await deployedCommit({ origins: parsed.targets, wanted: parsed.wanted })
  console.log(result.line)
  process.exit(result.ok ? 0 : 1)
}
