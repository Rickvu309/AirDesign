import {
  adminDelayDays,
  productVersion,
  type AdminHealth,
  type AdminHealthServices,
  type AdminSource,
} from "@airdesign/catalog"

import { iso, kept, link, record, rows, text, whole, type Json } from "./admin-ask.js"
import { isAdmin, type AdminDeps, type AdminDesk } from "./admin-data.js"
import {
  askGithub,
  githubNames,
  hogql,
  intercomOverview,
  linearAnswers,
  posthogNames,
  sentryIssues,
} from "./admin-sources.js"

type Live<Name extends keyof AdminHealthServices> =
  Extract<AdminHealthServices[Name], { state: "live" }> extends { data: infer Data } ? Data : never
type Deploy = NonNullable<Live<"github">["live"]>

const day = 86_400_000
const shownIssues = 5

export async function adminHealth(deps: AdminDeps, viewer: string | undefined): Promise<AdminHealth | "not-found"> {
  const desk = deps.desk
  if (!isAdmin(desk, viewer)) return "not-found"
  return {
    at: new Date(desk.now()).toISOString(),
    version: productVersion,
    commit: desk.commit ?? null,
    started: new Date(desk.started).toISOString(),
  }
}

const ended: Readonly<Record<string, Deploy["state"]>> = {
  success: "live",
  inactive: "live",
  failure: "failed",
  error: "failed",
}

async function readDeploy(desk: AdminDesk, deployment: Json): Promise<Deploy> {
  const statuses = rows(await askGithub(desk, `deployments/${String(deployment.id)}/statuses?per_page=20`)).map(record)
  const last = statuses.find(({ state }) => ended[String(state)] !== undefined)
  const went = statuses.find(({ state }) => state === "success") ?? last
  return {
    commit: text(deployment.sha),
    at: iso(went?.created_at ?? deployment.created_at),
    state: ended[String(last?.state)] ?? "running",
    link: link(`https://github.com/${desk.settings.github?.repo ?? ""}/commit/${text(deployment.sha)}`),
  }
}

async function runningDeploy(desk: AdminDesk, recent: readonly Json[]): Promise<Deploy | null> {
  if (desk.commit === undefined) return null
  const listed = recent.filter(({ sha }) => sha === desk.commit)
  const found = listed.length > 0 ? listed : rows(await askGithub(desk, `deployments?sha=${desk.commit}`)).map(record)
  const read = await Promise.all(found.slice(0, 3).map((deployment) => readDeploy(desk, deployment)))
  const went = read.find(({ state }) => state === "live") ?? read.find(({ state }) => state === "running")
  return went === undefined ? null : { ...went, state: "live" }
}

function deploys(desk: AdminDesk): Promise<AdminSource<Live<"github">>> {
  return kept(desk, "github:deploys", desk.settings.github ? undefined : githubNames, async () => {
    const recent = rows(await askGithub(desk, "deployments?per_page=20")).map(record)
    const [first] = recent
    const [live, last] = await Promise.all([
      runningDeploy(desk, recent),
      first === undefined ? null : readDeploy(desk, first),
    ])
    const same = last !== null && last.commit === live?.commit && last.state !== "failed"
    return {
      data: { live, newest: same ? live : last },
      link: `https://github.com/${desk.settings.github?.repo ?? ""}/deployments`,
    }
  })
}

async function errors(desk: AdminDesk): Promise<AdminSource<Live<"sentry">>> {
  const [found, deployed] = await Promise.all([sentryIssues(desk), deploys(desk)])
  if (found.state !== "live") return found
  const live = deployed.state === "live" ? deployed.data.live : null
  const since = Math.min(desk.started, live === null ? desk.started : Date.parse(live.at))
  const issues = found.data.map(({ title, where, ...issue }) => ({
    ...issue,
    title: title.slice(0, 200),
    where: where.slice(0, 200),
    sinceDeploy: Date.parse(issue.first) >= since,
  }))
  const started = issues.filter((issue) => issue.sinceDeploy).sort((a, b) => b.people - a.people)
  const older = issues.filter((issue) => !issue.sinceDeploy).sort((a, b) => b.seen.localeCompare(a.seen))
  return {
    ...found,
    data: {
      since: new Date(since).toISOString(),
      from: live === null ? "start" : "deploy",
      sinceDeploy: started.length,
      older: older.length,
      issues: [...started, ...older].slice(0, shownIssues),
    },
  }
}

function delays(desk: AdminDesk): Promise<AdminSource<Live<"posthog">>> {
  const posthog = desk.settings.posthog
  return kept(desk, "posthog:delays", posthog ? undefined : posthogNames, async () => {
    const first = (Math.floor(desk.now() / day) - (adminDelayDays - 1)) * day
    const values = { from: new Date(first).toISOString() }
    const [daily, pauses] = await Promise.all([
      hogql(
        desk,
        `select toString(toDate(toTimeZone(timestamp, 'UTC'))) as day, max(toFloat(properties.worst_ms)),
           sum(toFloat(properties.held))
         from events where event = 'thread_delay' and timestamp >= toDateTime({from}) group by day order by day`,
        values,
      ),
      hogql(
        desk,
        `select timestamp, toFloat(properties.held_ms) as lasted, toString(properties.route), toString(properties.tool)
         from events where event = 'thread_held' and timestamp >= toDateTime({from}) order by lasted desc limit 5`,
        values,
      ),
    ])
    const by = new Map(
      daily.map(([on, longest, held]) => [
        text(on),
        { longest: longest === null ? null : whole(longest), held: whole(held ?? 0) },
      ]),
    )
    return {
      data: {
        days: Array.from({ length: adminDelayDays }, (_, at) => {
          const on = new Date(first + at * day).toISOString().slice(0, 10)
          return { day: on, ...(by.get(on) ?? { longest: null, held: 0 }) }
        }),
        pauses: pauses.map(([at, lasted, route, tool]) => ({
          at: iso(at),
          lasted: whole(lasted),
          route: text(route, "none").slice(0, 120),
          tool: typeof tool !== "string" || tool === "none" ? null : text(tool).slice(0, 120),
        })),
      },
      link: `${posthog?.host ?? ""}/project/${posthog?.project ?? ""}`,
    }
  })
}

async function answersOnly(asking: Promise<AdminSource<object>>): Promise<AdminSource<Record<string, never>>> {
  const answer = await asking
  return answer.state === "live" ? { ...answer, data: {} } : answer
}

export function healthAsks(desk: AdminDesk): {
  readonly [Name in keyof AdminHealthServices]: () => Promise<AdminHealthServices[Name]>
} {
  return {
    sentry: () => errors(desk),
    posthog: () => delays(desk),
    github: () => deploys(desk),
    intercom: () => answersOnly(intercomOverview(desk)),
    linear: () => answersOnly(linearAnswers(desk)),
  }
}
