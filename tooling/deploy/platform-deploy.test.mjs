import { readFileSync } from "node:fs"
import { awaitPlatform, platformLine, readPlatform } from "./platform-deploy.mjs"
import { same } from "../shared/same.mjs"

const recorded = (name) =>
  JSON.parse(readFileSync(new URL(`./platform-fixtures/${name}.json`, import.meta.url), "utf8"))

const failedSha = "0429479e5fa119e5c555e35a1dca2f566aefec1c"
const deployedSha = "6d2a326b7ed50612b7d356d30daf01887229f93c"
const previous = "53a18be88a0000000000000000000000000000aa"

const platform = (rounds) => {
  const asked = []
  let round = 0
  let clock = 0
  const api = (path) => {
    asked.push(path)
    const answer = rounds[Math.min(round, rounds.length - 1)]
    return path.includes("/statuses") ? answer.statuses : answer.deployments
  }
  const wait = async (ms) => {
    round += 1
    clock += ms
  }
  return { api, wait, now: () => clock, asked, clock: () => clock }
}

const failed = { deployments: recorded("failed-deployments"), statuses: recorded("failed-statuses") }
const deployed = { deployments: recorded("deployed-deployments"), statuses: recorded("deployed-statuses") }
const started = { deployments: recorded("failed-deployments"), statuses: recorded("failed-statuses").slice(1) }
const errored = {
  deployments: recorded("failed-deployments"),
  statuses: recorded("failed-statuses").map((status) =>
    status.state === "failure" ? { ...status, state: "error" } : status,
  ),
}
const absent = { deployments: [], statuses: [] }

same("a failed build on the platform reads as failure", readPlatform({ sha: failedSha, ...platform([failed]) }), {
  state: "failure",
  at: "2026-12-10T13:07:16Z",
  sha: failedSha,
})
same("a finished deploy reads as success", readPlatform({ sha: deployedSha, ...platform([deployed]) }).state, "success")
same("a platform error reads as error", readPlatform({ sha: failedSha, ...platform([errored]) }).state, "error")
same(
  "a deploy still building reads as pending",
  readPlatform({ sha: failedSha, ...platform([started]) }).state,
  "pending",
)
same("no record reads as absent", readPlatform({ sha: failedSha, ...platform([absent]) }).state, "absent")
same(
  "a success later marked inactive by a newer deploy still reads as success",
  readPlatform({ sha: deployedSha, ...platform([{ ...deployed, statuses: recorded("superseded-statuses") }]) }).state,
  "success",
)

const asked = platform([failed])
readPlatform({ sha: failedSha, ...asked })
same(
  "it asks for the commit's records in the production environment",
  asked.asked[0],
  `repos/{owner}/{repo}/deployments?sha=${failedSha}&environment=airdesign%20%2F%20production`,
)
same(
  "it reads that record's statuses",
  asked.asked[1],
  "repos/{owner}/{repo}/deployments/8441550215/statuses?per_page=100",
)

const forged = {
  deployments: recorded("failed-deployments").map((record) => ({
    ...record,
    creator: { login: "someone", type: "User" },
  })),
  statuses: recorded("deployed-statuses"),
}
same(
  "a record someone other than the platform wrote is not the platform's",
  readPlatform({ sha: failedSha, ...platform([forged]) }).state,
  "absent",
)
const preview = {
  deployments: recorded("failed-deployments").map((record) => ({ ...record, environment: "airdesign / pr-3177" })),
  statuses: recorded("deployed-statuses"),
}
same(
  "a preview environment is not production",
  readPlatform({ sha: failedSha, ...platform([preview]) }).state,
  "absent",
)
same("a gh call that fails reads as absent", readPlatform({ sha: failedSha, api: () => undefined }).state, "absent")

const today = platform([absent, started, started, failed])
same(
  "the deploy of 10 December ends as failure on the round the platform wrote it",
  await awaitPlatform({ sha: failedSha, ...today }),
  { state: "failure", at: "2026-12-10T13:07:16Z", sha: failedSha },
)
same("it asks every fifteen seconds", today.clock(), 45_000)

const outage = platform([absent])
same("no record within three minutes is its own state", await awaitPlatform({ sha: failedSha, ...outage }), {
  state: "absent",
})
same("it stops asking for a record after three minutes", outage.clock(), 180_000)

const stuck = platform([absent, started])
same("a deploy with no verdict for ten minutes is pending", await awaitPlatform({ sha: failedSha, ...stuck }), {
  state: "pending",
})
same("the verdict wait counts from the record, not from the push", stuck.clock(), 15_000 + 600_000)

same(
  "the failure sentence says the platform failed the build and production kept the previous commit",
  platformLine({ state: "failure", at: "2026-12-10T13:07:16Z" }, failedSha, previous),
  "The API deploy of 0429479e5f failed on the platform at 20:07 ICT (failure), and production still serves the previous commit 53a18be88a.",
)
same(
  "an absent record says it cannot tell",
  platformLine({ state: "absent" }, failedSha),
  "The platform wrote no deployment record for 0429479e5f within 3 minutes, so this run cannot tell whether the API deployed.",
)
same(
  "a pending deploy says no verdict came",
  platformLine({ state: "pending" }, failedSha, previous),
  "The platform started the API deploy of 0429479e5f but gave no verdict within 10 minutes; production may still serve the previous commit 53a18be88a.",
)

console.log("platform-deploy tests passed")
