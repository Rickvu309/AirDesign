import { versionLabel, versionOf } from "../deploy/deploy-commit.mjs"
import { githubApi, platformEnvironment, platformRecord, platformState } from "../deploy/platform-deploy.mjs"
import { fetched, liveCommitOf } from "../deploy/smoke.mjs"

export const tokenVariable = "AIRDESIGN_SENTRY_TOKEN"
export const orgVariable = "AIRDESIGN_SENTRY_ORG"
export const projectVariable = "AIRDESIGN_SENTRY_PROJECT"
export const tokenScopes = "event:read and project:read"
export const sentryBase = "https://sentry.io/api/0"
export const releasePrefix = "airdesign@"

const pageLimit = 20
const listChunk = 20
const shownLimit = 10
const requestBound = 20_000
const dayMs = 24 * 60 * 60 * 1000
const searchDays = 90

export const errorsUsage = `pnpm where errors --since <commit>

After pnpm land prints merged and production serves the commit, prints what changed in production since it:
the error groups that first appeared in a release at or after <commit>, the groups that got worse, which of
the commits production served, and the HogQL that lists thread_held events reported at or after <commit>.
It only reads. Releases are named airdesign@<version>+<commit>, so the range comes from git, not from time.

It prints no text an error carries: each group is its error type, counts, the release and the file and line
in this repository that threw it. Exit 0 means nothing new, 1 lists what is, 2 means it could not tell.

It reads Sentry with three environment variables, never a file or an argument:
  ${tokenVariable}    a Sentry auth token with only the ${tokenScopes} scopes
  ${orgVariable}      the organisation slug
  ${projectVariable}  the project slug`

export const missingLine = (missing) =>
  `where errors: set ${missing.join(", ")} (a Sentry auth token with only the ${tokenScopes} scopes, the organisation slug and the project slug), then run it again.`

export const afterMergeLine = (env, commit) =>
  [tokenVariable, orgVariable, projectVariable].every((name) => env[name])
    ? `once production serves ${commit === undefined ? "it" : commit.slice(0, 10)}, read the errors since: pnpm where errors --since ${commit ?? "<its commit on main>"}`
    : undefined

export const parseErrorsArgs = (argv) => {
  if (argv.includes("--help") || argv.includes("-h")) return { help: true }
  const at = argv.indexOf("--since")
  const since = at === -1 ? undefined : argv[at + 1]
  const stray = argv.filter((word, index) => index !== at && index !== at + 1)
  if (stray.length > 0) return { fault: `${stray[0]} is not an argument of pnpm where errors` }
  if (since === undefined || since.startsWith("-") || !/^[0-9a-f]{7,40}$/i.test(since))
    return { fault: "pnpm where errors takes --since <commit>, a commit on origin/main of 7 to 40 hex characters" }
  return { since: since.toLowerCase() }
}

export const commitsSince = ({ git, since }) => {
  const resolved = git(["rev-parse", "--verify", "--quiet", `${since}^{commit}`])
  if (resolved.status !== 0)
    return {
      fault: `git does not know ${since}. Run git fetch origin main, then pass a commit from git log origin/main.`,
    }
  const full = resolved.stdout.trim()
  if (git(["merge-base", "--is-ancestor", full, "origin/main"]).status !== 0)
    return {
      fault: `${full.slice(0, 10)} is not on origin/main, so production never served it and no release names it. Pass a commit from git log origin/main.`,
    }
  const later = git(["rev-list", "--ancestry-path", `${full}..origin/main`])
  if (later.status !== 0) return { fault: `git could not list the commits after ${full.slice(0, 10)}.` }
  const commits = [...later.stdout.split("\n").filter(Boolean), full]
  const time = Number(git(["show", "-s", "--format=%ct", full]).stdout.trim()) * 1000
  return { since: full, commits, time }
}

export const contains = (git, live, since) =>
  live !== undefined && git(["merge-base", "--is-ancestor", since, live]).status === 0

class ReadFault extends Error {}

const nextCursor = (link) => {
  for (const part of (link ?? "").split(",")) {
    if (/rel="next"/.test(part) && /results="true"/.test(part)) return /cursor="([^"]+)"/.exec(part)?.[1]
  }
  return undefined
}

const faultOf = (status, retryAfter, what) => {
  if (status === 401)
    return `Sentry refused the token in ${tokenVariable} (401): it is wrong, expired or revoked. Make a new one with only ${tokenScopes}.`
  if (status === 403)
    return `Sentry answered 403 to ${what}: the token in ${tokenVariable} lacks ${tokenScopes} for this organisation.`
  if (status === 404)
    return `Sentry answered 404 to ${what}: check ${orgVariable} and ${projectVariable}, and that the token's account can see that project.`
  if (status === 429)
    return `Sentry is limiting reads (429). Wait ${Number(retryAfter) > 0 ? Number(retryAfter) : 60} s and run it again.`
  return `Sentry answered ${status} to ${what}. Run it again later.`
}

export const sentryReader = ({ token, org, project, fetch: ask = globalThis.fetch, base = sentryBase }) => {
  const get = async (route, what, params = {}) => {
    const url = new URL(`${base}${route}`)
    for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value)
    let reply
    try {
      reply = await ask(url, {
        headers: { authorization: `Bearer ${token}`, accept: "application/json" },
        redirect: "error",
        signal: AbortSignal.timeout(requestBound),
      })
    } catch (error) {
      throw new ReadFault(
        `could not reach Sentry for ${what} (${error instanceof Error ? error.name : "error"}). Run it again.`,
      )
    }
    if (reply.status !== 200) {
      await reply.body?.cancel?.()
      throw new ReadFault(faultOf(reply.status, reply.headers.get("retry-after"), what))
    }
    try {
      return { json: await reply.json(), next: nextCursor(reply.headers.get("link")) }
    } catch {
      throw new ReadFault(`Sentry's answer to ${what} was not JSON. Run it again later.`)
    }
  }
  const pages = async (route, what, params, stop = () => false) => {
    const all = []
    let cursor
    for (let page = 0; page < pageLimit; page += 1) {
      const { json, next } = await get(route, what, cursor === undefined ? params : { ...params, cursor })
      if (!Array.isArray(json)) throw new ReadFault(`Sentry's answer to ${what} was not a list. Run it again later.`)
      all.push(...json)
      if (next === undefined || stop(json)) return all
      cursor = next
    }
    throw new ReadFault(
      `${what} runs past ${pageLimit} pages, so it was not read whole. Pass a later commit to --since.`,
    )
  }
  const orgPath = `/organizations/${encodeURIComponent(org)}`
  return {
    projectId: async () =>
      String(
        (await get(`/projects/${encodeURIComponent(org)}/${encodeURIComponent(project)}/`, "the project")).json.id,
      ),
    releases: (projectId, from) =>
      pages(
        `${orgPath}/releases/`,
        "the release list",
        { project: projectId, query: releasePrefix, per_page: "100" },
        (page) => page.length > 0 && Date.parse(page[page.length - 1].dateCreated) < from,
      ),
    issues: (projectId, query, days) =>
      pages(`${orgPath}/issues/`, "the issue list", {
        project: projectId,
        query,
        statsPeriod: `${days}d`,
        sort: "freq",
        limit: "100",
      }),
    latest: async (id) =>
      (await get(`${orgPath}/issues/${encodeURIComponent(id)}/events/latest/`, "an issue's latest event")).json,
  }
}

const releaseName = /^airdesign@\d{1,4}\.\d{1,4}\.\d{1,6}\+([0-9a-f]{40})$/

export const commitOfRelease = (version) => releaseName.exec(typeof version === "string" ? version : "")?.[1]

const shortRelease = (version) => version.replace(/\+([0-9a-f]{10})[0-9a-f]{30}$/, "+$1")

const errorType = /^[A-Za-z_$][\w$.]{0,39}$/

export const shownTitle = (issue) => {
  const type = String(issue?.metadata?.type ?? "")
  return errorType.test(type) ? type : "an error without a type"
}

const longId = /[0-9a-f]{12,}|\d{6,}/i

export const repoFile = (name, tracked) => {
  const segments = String(name ?? "")
    .replace(/^[a-z][a-z0-9+.-]*:\/*[^/]*/i, "")
    .replace(/[?#].*$/, "")
    .split("/")
    .filter((segment) => segment !== "" && segment !== "." && segment !== ".." && segment !== "~")
  for (let from = 0; from < segments.length - 1; from += 1) {
    const tail = segments.slice(from).join("/")
    const found = tracked.filter((file) => file === tail || file.endsWith(`/${tail}`))
    if (found.length === 1 && !longId.test(found[0])) return found[0]
    if (found.length > 1) return undefined
  }
  return undefined
}

export const topFrame = (event, tracked) => {
  const exception = (event?.entries ?? []).find((entry) => entry?.type === "exception")
  const values = Array.isArray(exception?.data?.values) ? exception.data.values : []
  for (const value of [...values].reverse()) {
    const frames = Array.isArray(value?.stacktrace?.frames) ? value.stacktrace.frames : []
    for (const frame of [...frames].reverse()) {
      if (frame?.inApp !== true) continue
      const file = repoFile(frame.filename, tracked)
      if (file === undefined) continue
      const line = Number(frame.lineNo)
      return Number.isInteger(line) && line > 0 && line < 1_000_000 ? `${file}:${line}` : file
    }
  }
  return "no frame in this repository"
}

export const ictTime = (iso) => {
  if (!Number.isFinite(Date.parse(iso))) return "at an unknown time"
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(iso))
      .map((part) => [part.type, part.value]),
  )
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute} ICT`
}

export const holdQuery = (commits) => `SELECT
    properties.tool AS tool,
    properties.route AS route,
    count() AS holds,
    max(toFloat(properties.held_ms)) AS worst_held_ms,
    max(toFloat(properties.cpu_ms)) AS worst_cpu_ms,
    substring(properties.commit, 1, 10) AS commit
FROM events
WHERE event = 'thread_held'
    AND properties.commit IN (${commits.map((commit) => `'${commit}'`).join(", ")})
GROUP BY tool, route, commit
ORDER BY worst_held_ms DESC`

const plural = (count, one, many = `${one}s`) => `${count} ${count === 1 ? one : many}`

const counted = (value) => {
  const number = Number(value)
  return Number.isSafeInteger(number) && number >= 0 ? number : 0
}

const chunks = (items, size) =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, at) => items.slice(at * size, at * size + size))

const listValue = (versions) => `[${versions.map((version) => `"${version}"`).join(", ")}]`

const issueLine = async ({ reader, issue, release, tracked }) => {
  let frame
  try {
    frame = topFrame(await reader.latest(issue.id), tracked)
  } catch (error) {
    if (!(error instanceof ReadFault)) throw error
    frame = "frame unread"
  }
  const fields = [
    shownTitle(issue),
    `${plural(counted(issue.count), "event")}, ${plural(counted(issue.userCount), "person", "people")}`,
    `first seen ${ictTime(issue.firstSeen)}`,
    ...(release === undefined ? [] : [shortRelease(release)]),
    frame,
  ]
  return `  ${fields.join(" | ")}`
}

const servedLines = ({ since, commits, deployed, live }) => {
  const short = since.slice(0, 10)
  const serves = live
    .map(({ label, commit, holds }) =>
      commit === undefined
        ? `the ${label} could not be asked which commit it serves`
        : `the ${label} serves ${commit.slice(0, 10)}${holds ? "" : `, which does not contain ${short}`}`,
    )
    .join("; ")
  if (deployed === undefined)
    return `served   the deployment records could not be read, or do not reach back to ${short}, so which of the ${plural(commits.length, "commit")} the API deployed is unknown; ${serves}.`
  const ok = commits.filter((commit) => deployed.get(commit) === "success")
  const failed = commits.filter((commit) => ["failure", "error"].includes(deployed.get(commit)))
  const api =
    ok.length === 0
      ? `the API deployed none of the ${plural(commits.length, "commit")} since ${short}`
      : `the API deployed ${ok.length} of ${plural(commits.length, "commit")} since ${short} (${ok.map((commit) => commit.slice(0, 10)).join(", ")})${failed.length > 0 ? `, and its deploy of ${failed.map((commit) => commit.slice(0, 10)).join(", ")} failed` : ""}; the others were skipped by the deploy`
  return `served   ${api}; ${serves}.`
}

export const whereErrors = async ({ args, env, git, reader, deployments, live, say, now = Date.now() }) => {
  if (args.help) {
    say(errorsUsage)
    return 0
  }
  if (args.fault !== undefined) {
    say(`where errors: ${args.fault}\n${errorsUsage.split("\n")[0]}`)
    return 2
  }
  const missing = [tokenVariable, orgVariable, projectVariable].filter((name) => !env[name])
  if (missing.length > 0) {
    say(missingLine(missing))
    return 2
  }
  git(["fetch", "--quiet", "origin", "main"])
  const range = commitsSince({ git, since: args.since })
  if (range.fault !== undefined) {
    say(`where errors: ${range.fault}`)
    return 2
  }
  const { since, commits, time } = range
  const short = since.slice(0, 10)
  const days = Math.ceil((now - time) / dayMs) + 1
  if (!(days <= searchDays)) {
    say(
      `where errors: ${short} is older than the ${searchDays} days Sentry's issue search covers, so it cannot tell what changed since. Pass a later commit.`,
    )
    return 2
  }
  const inRange = new Set(commits)
  const serving = (await live()).map((each) => ({ ...each, holds: contains(git, each.commit, since) }))
  const lines = [`since    ${short}, ${plural(commits.length, "commit")} on origin/main at or after it`]
  lines.push(servedLines({ since, commits, deployed: deployments(commits, time), live: serving }))
  if (!serving.some((each) => each.holds)) {
    lines.push(
      serving.some((each) => each.commit === undefined)
        ? `verdict  cannot tell: production could not be asked which commit it serves. Run this again.`
        : `verdict  production does not serve ${short} yet. Run this again once it does.`,
    )
    say(lines.join("\n"))
    return 2
  }
  const behind = serving.filter((each) => !each.holds).map((each) => each.label)
  const tracked = git(["ls-files"]).stdout.split("\n").filter(Boolean)
  const sentry = reader({ token: env[tokenVariable], org: env[orgVariable], project: env[projectVariable] })
  try {
    const projectId = await sentry.projectId()
    const releases = (await sentry.releases(projectId, time - dayMs)).filter((release) =>
      inRange.has(commitOfRelease(release?.version)),
    )
    const seen = new Set(releases.map((release) => commitOfRelease(release.version)))
    const unseen = commits.filter((commit) => !seen.has(commit))
    lines.push(
      releases.length === 0
        ? `releases Sentry has never seen a release for any of the ${plural(commits.length, "commit")}: no error came from them`
        : `releases Sentry has ${releases.length} of the ${plural(commits.length, "commit")}${unseen.length === 0 ? "" : `; it has never seen ${unseen.length === 1 ? `airdesign@...+${unseen[0].slice(0, 10)}` : `the other ${unseen.length}`}, so no error came from ${unseen.length === 1 ? "it" : "them"}`}`,
    )
    const fresh = []
    for (const release of releases.filter((each) => Number(each.newGroups) > 0)) {
      const found = await sentry.issues(projectId, `firstRelease:"${release.version}"`, days)
      for (const issue of found) fresh.push({ issue, release: release.version })
    }
    const freshIds = new Set(fresh.map(({ issue }) => issue.id))
    const worse = []
    for (const group of chunks(
      releases.map((release) => release.version),
      listChunk,
    )) {
      for (const issue of await sentry.issues(projectId, `release:${listValue(group)} is:unresolved`, days))
        if (
          !freshIds.has(issue.id) &&
          ["regressed", "escalating"].includes(issue.substatus) &&
          !worse.some((each) => each.id === issue.id)
        )
          worse.push(issue)
    }
    lines.push(`new      ${plural(fresh.length, "group")} first seen in a release at or after ${short}`)
    for (const { issue, release } of fresh.slice(0, shownLimit))
      lines.push(await issueLine({ reader: sentry, issue, release, tracked }))
    if (fresh.length > shownLimit) lines.push(`  and ${fresh.length - shownLimit} more`)
    lines.push(`worse    ${plural(worse.length, "older group")} regressed or escalating in those releases`)
    for (const issue of worse.slice(0, shownLimit))
      lines.push(`${await issueLine({ reader: sentry, issue, release: undefined, tracked })} | ${issue.substatus}`)
    if (worse.length > shownLimit) lines.push(`  and ${worse.length - shownLimit} more`)
    lines.push(
      "holds    thread_held events come from PostHog, which this command does not read. Run this HogQL with the PostHog connector's execute-sql (no rows means no hold past 2 s):",
      "",
      holdQuery(commits),
      "",
    )
    const found = fresh.length > 0 || worse.length > 0
    const partly = behind.length === 0 ? "" : `; the ${behind.join(" and the ")} does not serve ${short} yet`
    lines.push(
      found
        ? `verdict  ${plural(fresh.length, "new group")} and ${plural(worse.length, "worse group")} since ${short}, listed above${partly}`
        : behind.length === 0
          ? `verdict  nothing new since ${short}`
          : `verdict  cannot tell yet: nothing new so far${partly}. Run this again once it does.`,
    )
    say(lines.join("\n"))
    return found ? 1 : behind.length === 0 ? 0 : 2
  } catch (error) {
    if (!(error instanceof ReadFault)) throw error
    say(`where errors: ${error.message}`)
    return 2
  }
}

export const deploymentsOf = ({ api = githubApi, commits, since }) => {
  const wanted = new Set(commits)
  const listed = api(
    `repos/{owner}/{repo}/deployments?environment=${encodeURIComponent(platformEnvironment)}&per_page=100`,
  )
  if (!Array.isArray(listed)) return undefined
  const oldest = Math.min(...listed.map((record) => Date.parse(record?.created_at)).filter(Number.isFinite))
  if (listed.length >= 100 && !(oldest <= since)) return undefined
  const states = new Map()
  for (const sha of new Set(listed.map((record) => record?.sha).filter((sha) => wanted.has(sha)))) {
    const record = platformRecord(listed.filter((each) => each?.sha === sha))
    if (record !== undefined)
      states.set(sha, platformState(api(`repos/{owner}/{repo}/deployments/${record.id}/statuses?per_page=100`)).state)
  }
  return states
}

export const liveCommits = async ({ read = fetched } = {}) =>
  Promise.all(
    ["api", "web"].map(async (app) => ({
      label: versionLabel[app],
      commit: liveCommitOf(await read(`${versionOf[app]}/version`)),
    })),
  )
