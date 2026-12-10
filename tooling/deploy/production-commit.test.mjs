import { versionOf } from "./deploy-commit.mjs"
import { deployedCommit, parseWait } from "./production-commit.mjs"
import { same } from "../shared/same.mjs"

const older = "a".repeat(40)
const wanted = "b".repeat(40)
const newer = "c".repeat(40)
const origin = "https://api.example"

const production = ({ answers, contains = [], older: count = 3 }) => {
  let clock = 0
  const asked = []
  const waits = []
  const read = async (url) => {
    asked.push(url)
    const answer = answers[Math.min(asked.length - 1, answers.length - 1)]
    return answer === undefined ? { status: 0, json: undefined } : { status: 200, json: { commit: answer } }
  }
  const git = (args) => {
    if (args[0] === "fetch") return { status: 0, stdout: "" }
    if (args[0] === "cat-file") return { status: [older, wanted, newer].some((sha) => args[2].startsWith(sha)) ? 0 : 1 }
    if (args[0] === "merge-base") return { status: contains.includes(args[3]) ? 0 : 1 }
    if (args[0] === "rev-list")
      return args[2] === `${older}..${wanted}` ? { status: 0, stdout: `${count}\n` } : { status: 0, stdout: "0\n" }
    throw new Error(`unexpected git ${args.join(" ")}`)
  }
  const wait = async (ms) => {
    waits.push(ms)
    clock += ms
  }
  const now = () => clock
  return { read, git, wait, now, asked, waits }
}

const reached = production({ answers: [older, older, wanted] })
same("the deployed commit passes once production serves it", await deployedCommit({ origin, wanted, ...reached }), {
  ok: true,
  line: `production API serves ${wanted.slice(0, 12)}, which contains ${wanted.slice(0, 12)}`,
})
same("it asks the API's version", reached.asked[0], `${origin}/version`)
same("it waits twenty seconds between asks", reached.waits, [20_000, 20_000])

const moved = production({ answers: [newer], contains: [newer] })
same(
  "a newer commit that contains the deployed one passes",
  (await deployedCommit({ origin, wanted, ...moved })).ok,
  true,
)

const unreachable = production({ answers: [undefined, wanted] })
same(
  "an API that does not answer yet is asked again",
  (await deployedCommit({ origin, wanted, ...unreachable })).ok,
  true,
)

const noRecord = () => ({ state: "absent" })
const stuck = production({ answers: [older] })
same(
  "production still at an older commit after fifteen minutes fails and says how far behind it is",
  await deployedCommit({ origin, wanted, ...stuck, platform: noRecord }),
  {
    ok: false,
    line: `After 15 minutes: production API still serves ${older.slice(0, 12)}, 3 commits older than ${wanted.slice(0, 12)}; the platform has no deployment record for ${wanted.slice(0, 12)}.`,
  },
)
same(
  "it gives up after fifteen minutes",
  stuck.waits.reduce((sum, ms) => sum + ms, 0),
  15 * 60_000,
)

const silent = production({ answers: [undefined] })
same(
  "an API that never answers fails",
  (await deployedCommit({ origin, wanted, ...silent, platform: noRecord })).line,
  `After 15 minutes: production API answers no commit; the platform has no deployment record for ${wanted.slice(0, 12)}.`,
)

const tenDecember = production({ answers: [wanted, older] })
const recordsAsked = []
same(
  "the 10 December wait names the web app ahead of the API and the platform's failed deployment",
  await deployedCommit({
    origins: [
      { origin: "https://studio.example", label: "web app" },
      { origin, label: "production API" },
    ],
    wanted,
    ...tenDecember,
    read: async (url) => ({ status: 200, json: { commit: url.startsWith("https://studio") ? wanted : older } }),
    platform: (sha) => {
      recordsAsked.push(sha)
      return { state: "failure", at: "2026-12-10T13:07:16Z" }
    },
  }),
  {
    ok: false,
    line: `After 15 minutes: production API still serves ${older.slice(0, 12)}, 3 commits older than ${wanted.slice(0, 12)}; the web app already serves ${wanted.slice(0, 12)}, ahead of the production API; the platform's deployment record for ${wanted.slice(0, 12)} says failure at 20:07 ICT, so the API keeps its older commit until a later deploy succeeds.`,
  },
)
same("it reads the platform's record for the wanted commit once, when it gives up", recordsAsked, [wanted])

const webBehind = production({ answers: [older] })
const notAsked = []
same(
  "a web app that is behind is named without asking the platform",
  await deployedCommit({
    origins: [{ origin: "https://studio.example", label: "web app" }],
    wanted,
    ...webBehind,
    platform: (sha) => notAsked.push(sha),
  }),
  {
    ok: false,
    line: `After 15 minutes: web app still serves ${older.slice(0, 12)}, 3 commits older than ${wanted.slice(0, 12)}.`,
  },
)
same("the platform is the API's, so a web wait never asks it", notAsked, [])

const both = production({ answers: [older, wanted] })
same(
  "the web app and the API must both serve the commit before the wait ends",
  await deployedCommit({
    origins: [
      { origin: "https://studio.example", label: "web app" },
      { origin, label: "production API" },
    ],
    wanted,
    ...both,
  }),
  {
    ok: true,
    line: `web app serves ${wanted.slice(0, 12)}, which contains ${wanted.slice(0, 12)}; production API serves ${wanted.slice(0, 12)}, which contains ${wanted.slice(0, 12)}`,
  },
)
same("it asks each app once per round", both.asked.slice(0, 2), ["https://studio.example/version", `${origin}/version`])
same("one round waits once, for every app", both.waits, [20_000])

same("a journey wait names the web app and the API", parseWait([wanted, "web", "api"]), {
  wanted,
  targets: [
    { origin: versionOf.web, label: "web app" },
    { origin: versionOf.api, label: "production API" },
  ],
})
same("the old one-origin form still names the API", parseWait([`${origin}/`, wanted]), {
  wanted,
  targets: [{ origin, label: "production API" }],
})

console.log("production-commit tests passed")
