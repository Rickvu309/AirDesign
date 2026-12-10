import { spawnSync } from "node:child_process"
import { setTimeout as sleep } from "node:timers/promises"

export const platformEnvironment = "airdesign / production"
export const platformBot = "railway-app[bot]"

const terminal = new Set(["success", "failure", "error"])
const askEvery = 15_000
export const recordWithin = 3 * 60_000
export const verdictWithin = 10 * 60_000

export const ict = (iso) =>
  `${new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Ho_Chi_Minh",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(iso))} ICT`

export function platformRecord(deployments) {
  if (!Array.isArray(deployments)) return undefined
  return deployments
    .filter((record) => record?.environment === platformEnvironment && record?.creator?.login === platformBot)
    .sort((left, right) => right.id - left.id)[0]
}

export function platformState(statuses) {
  if (!Array.isArray(statuses)) return { state: "pending" }
  const ended = [...statuses].reverse().find((status) => terminal.has(status?.state))
  return ended === undefined ? { state: "pending" } : { state: ended.state, at: ended.created_at }
}

export const githubApi = (path) => {
  const result = spawnSync("gh", ["api", path], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    timeout: 30_000,
  })
  if (result.status !== 0) return undefined
  try {
    return JSON.parse(result.stdout)
  } catch {
    return undefined
  }
}

export function readPlatform({ sha, api = githubApi }) {
  const record = platformRecord(
    api(`repos/{owner}/{repo}/deployments?sha=${sha}&environment=${encodeURIComponent(platformEnvironment)}`),
  )
  if (record === undefined) return { state: "absent" }
  return { ...platformState(api(`repos/{owner}/{repo}/deployments/${record.id}/statuses?per_page=100`)), sha }
}

export function platformLine({ state, at }, sha, live) {
  const short = sha.slice(0, 10)
  const serving =
    live === undefined || live === sha ? "the previous commit" : `the previous commit ${live.slice(0, 10)}`
  if (state === "success") return `The platform deployed the API at ${short}${at ? ` at ${ict(at)}` : ""}.`
  if (state === "failure" || state === "error")
    return `The API deploy of ${short} failed on the platform${at ? ` at ${ict(at)}` : ""} (${state}), and production still serves ${serving}.`
  if (state === "pending")
    return `The platform started the API deploy of ${short} but gave no verdict within ${verdictWithin / 60_000} minutes; production may still serve ${serving}.`
  return `The platform wrote no deployment record for ${short} within ${recordWithin / 60_000} minutes, so this run cannot tell whether the API deployed.`
}

export async function awaitPlatform({ sha, api = githubApi, wait = sleep, now = Date.now }) {
  const started = now()
  let seen
  for (;;) {
    const read = readPlatform({ sha, api })
    if (read.state !== "absent" && seen === undefined) seen = now()
    if (terminal.has(read.state)) return read
    const over = seen === undefined ? now() - started >= recordWithin : now() - seen >= verdictWithin
    if (over) return { state: read.state }
    await wait(askEvery)
  }
}
