import assert from "node:assert/strict"
import { execFileSync, spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { runner } from "../land-pull/land-git.mjs"
import {
  commitsSince,
  deploymentsOf,
  holdQuery,
  parseErrorsArgs,
  sentryBase,
  sentryReader,
  shownTitle,
  topFrame,
  whereErrors,
} from "./errors.mjs"

const fixture = (name) =>
  JSON.parse(fs.readFileSync(new URL(`./fixtures/sentry/${name}.json`, import.meta.url), "utf8"))
const token = "recorded-test-token-not-a-secret-5c1e0a77d2b94f68"
const env = { AIRDESIGN_SENTRY_TOKEN: token, AIRDESIGN_SENTRY_ORG: "acme-org", AIRDESIGN_SENTRY_PROJECT: "airdesign" }

globalThis.fetch = () => {
  throw new Error("a test reached the network")
}

const repo = fs.mkdtempSync(path.join(os.tmpdir(), "where-errors-"))
const sh = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim()
sh("init", "-q", "-b", "main")
sh("config", "user.email", "test@localhost")
sh("config", "user.name", "test")
const commit = (file, words, message) => {
  fs.writeFileSync(path.join(repo, file), words)
  sh("add", file)
  sh("commit", "-q", "-m", message)
  return sh("rev-parse", "HEAD")
}
const base = commit("a.txt", "a", "base")
const since = commit("b.txt", "b", "since")
const broke = commit("c.txt", "c", "broke")
sh("revert", "--no-edit", broke)
const reverted = sh("rev-parse", "HEAD")
const newest = commit("d.txt", "d", "newest")
sh("update-ref", "refs/remotes/origin/main", newest)
sh("switch", "-q", "-c", "side", since)
const side = commit("e.txt", "e", "side")
sh("switch", "-q", "main")
const git = runner("git", repo)

const range = commitsSince({ git, since: since.slice(0, 8) })
same(
  range.commits,
  [newest, reverted, broke, since],
  "the range is every main commit that contains since, newest first",
)
assert.equal(range.since, since)
assert.match(commitsSince({ git, since: side }).fault, /is not on origin\/main, so production never served it/)
assert.match(commitsSince({ git, since: "deadbee" }).fault, /git does not know deadbee/)
same(commitsSince({ git, since: newest }).commits, [newest])
assert.ok(!range.commits.includes(base))

function same(left, right, message) {
  assert.deepEqual(left, right, message)
}

const release = (sha, fields = {}) => ({
  version: `airdesign@0.0.1+${sha}`,
  shortVersion: `airdesign@0.0.1+${sha.slice(0, 12)}`,
  dateCreated: "2026-12-11T07:00:00.000000Z",
  firstEvent: "2026-12-11T07:00:04.000000Z",
  lastEvent: "2026-12-11T09:41:55.000000Z",
  newGroups: 0,
  projects: [{ id: 4508123456789012, slug: "airdesign", name: "airdesign" }],
  ...fields,
})

const reply = (body, { status = 200, headers = {} } = {}) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  })

const nextLink = (url, cursor) => ({
  link: `<${url}>; rel="previous"; results="false"; cursor="0:0:1", <${url}&cursor=${cursor}>; rel="next"; results="true"; cursor="${cursor}"`,
})
const lastLink = (url) => ({
  link: `<${url}>; rel="previous"; results="true"; cursor="0:0:1", <${url}>; rel="next"; results="false"; cursor="0:200:0"`,
})

const recorded = ({ releases = [[]], fresh = {}, touched = [], fail } = {}) => {
  const asked = []
  const fetch = async (url, init) => {
    const where = new URL(url)
    asked.push({ url: where, init })
    assert.equal(`${where.origin}/api/0`, sentryBase, "every read goes to Sentry's API, which the test replaces")
    if (fail !== undefined) return fail()
    const route = where.pathname.replace("/api/0", "")
    const query = where.searchParams.get("query") ?? ""
    const cursor = where.searchParams.get("cursor")
    if (route === "/projects/acme-org/airdesign/") return reply(fixture("project"))
    if (route === "/organizations/acme-org/releases/") {
      const page = cursor === null ? 0 : Number(cursor.split(":")[1])
      const more = page + 1 < releases.length
      return reply(releases[page], { headers: more ? nextLink(where.href, `0:${page + 1}:0`) : lastLink(where.href) })
    }
    if (route === "/organizations/acme-org/issues/" && query.startsWith("firstRelease:")) {
      const pages = fresh[/"(.+)"/.exec(query)[1]] ?? [[]]
      const page = cursor === null ? 0 : Number(cursor.split(":")[1])
      const more = page + 1 < pages.length
      return reply(pages[page], { headers: more ? nextLink(where.href, `0:${page + 1}:0`) : lastLink(where.href) })
    }
    if (route === "/organizations/acme-org/issues/" && query.startsWith("release:["))
      return reply(touched, { headers: lastLink(where.href) })
    if (/^\/organizations\/acme-org\/issues\/\d+\/events\/latest\/$/.test(route)) return reply(fixture("event-latest"))
    return reply({ detail: "not recorded" }, { status: 404 })
  }
  return { asked, reader: (settings) => sentryReader({ ...settings, fetch }) }
}

const serving = (commitSha) => async () => [
  { label: "production API", commit: commitSha },
  { label: "web app", commit: commitSha },
]

const answer = async ({
  sentry,
  live = serving(newest),
  deployments = () =>
    new Map([
      [newest, "success"],
      [since, "success"],
      [broke, "failure"],
    ]),
  args = { since: since.slice(0, 10) },
  environment = env,
}) => {
  const said = []
  const code = await whereErrors({
    args,
    env: environment,
    git,
    reader: sentry.reader,
    deployments,
    live,
    say: (text) => said.push(text),
  })
  const text = said.join("\n")
  assert.ok(!text.includes(token), "no part of the token is ever printed")
  assert.ok(!text.includes(token.slice(8, 24)))
  for (const { init } of sentry.asked) assert.equal(init.headers.authorization, `Bearer ${token}`)
  for (const { url } of sentry.asked) assert.ok(!url.href.includes(token), "the token never rides in a URL")
  return { code, text }
}

{
  const sentry = recorded({ releases: [[release(newest), release(since)]] })
  const { code, text } = await answer({ sentry })
  assert.equal(code, 0)
  assert.match(text, /^since {4}[0-9a-f]{10}, 4 commits on origin\/main at or after it$/m)
  assert.match(
    text,
    new RegExp(
      `the API deployed 2 of 4 commits since ${since.slice(0, 10)} \\(${newest.slice(0, 10)}, ${since.slice(0, 10)}\\), and its deploy of ${broke.slice(0, 10)} failed`,
    ),
  )
  assert.match(
    text,
    /releases Sentry has 2 of the 4 commits; it has never seen the other 2, so no error came from them/,
  )
  assert.match(text, /new {6}0 groups/)
  assert.match(text, /worse {4}0 older groups/)
  assert.match(text, new RegExp(`verdict  nothing new since ${since.slice(0, 10)}$`))
  assert.ok(text.includes(holdQuery(range.commits)))
}

{
  const sentry = recorded({
    releases: [
      [release(newest, { newGroups: 2 }), release(reverted)],
      [release(since), release(base)],
    ],
    fresh: { [`airdesign@0.0.1+${newest}`]: [[fixture("issue-new-plain")], [fixture("issue-new-private")]] },
    touched: [fixture("issue-regressed"), fixture("issue-ongoing"), fixture("issue-new-plain")],
  })
  const { code, text } = await answer({ sentry })
  assert.equal(code, 1)
  assert.match(
    text,
    /releases Sentry has 3 of the 4 commits; it has never seen airdesign@\.\.\.\+[0-9a-f]{10}, so no error came from it/,
  )
  assert.match(text, /new {6}2 groups first seen in a release at or after/)
  assert.match(
    text,
    /TypeError: Cannot read properties of undefined \(reading \[text\]\) \| 14 events, 3 people \| first seen 2026-12-11 14:10 ICT \| airdesign@0\.0\.1\+[0-9a-f]{10} \| \/assets\/export-4f2a9c1b\.js:212/,
  )
  assert.match(text, /worse {4}1 older group regressed or escalating/)
  assert.match(
    text,
    /RangeError: Maximum call stack size exceeded \| 311 events, 9 people \| first seen 2026-11-20 10:00 ICT \| .* \| regressed/,
  )
  assert.doesNotMatch(text, /AbortError/, "an ongoing group is not worse")
  assert.match(text, /verdict  2 new groups and 1 worse group since/)
  const releasePages = sentry.asked.filter(({ url }) => url.pathname.endsWith("/releases/"))
  assert.equal(releasePages.length, 2, "it reads the second page of releases")
  const freshPages = sentry.asked.filter(({ url }) => (url.searchParams.get("query") ?? "").startsWith("firstRelease:"))
  assert.equal(freshPages.length, 2, "it reads the second page of new groups")
  for (const leak of [
    "Acme",
    "board plan",
    "ana.lopez",
    "example.com",
    "Zx81kQpLmN2r",
    "Qw81kQpLmN2r",
    "linksecret42",
    "abcdefghijkl",
    "203.0.113.7",
    "user_8812",
    "8f0e1d2c3b4a",
    "6100000002",
    "AIRDESIGN-2L",
    "sentry.io/issues",
    "exportDeck(",
    "renamed",
  ])
    assert.ok(!text.includes(leak), `the output holds no ${leak}`)
  const privateLine = text.split("\n").find((line) => line.includes("Could not export"))
  assert.match(
    privateLine,
    /^ {2}Error: Could not export deck \[text\] for \[email\] from \[link\] at \[path\] and \[path\] \| /,
  )
  assert.ok(privateLine.split(" | ")[0].length <= "  Error: ".length + 80 + 3)
}

{
  const sentry = recorded({ releases: [[release(base)]] })
  const { code, text } = await answer({ sentry })
  assert.equal(code, 0)
  assert.match(text, /releases Sentry has never seen a release for any of the 4 commits: no error came from them/)
  assert.match(text, /verdict  nothing new since/)
}

for (const [status, headers, pattern] of [
  [429, { "retry-after": "37" }, /^where errors: Sentry is limiting reads \(429\)\. Wait 37 s and run it again\.$/],
  [
    401,
    {},
    /^where errors: Sentry refused the token in AIRDESIGN_SENTRY_TOKEN \(401\): it is wrong, expired or revoked\. Make a new one with only event:read and project:read\.$/,
  ],
]) {
  const sentry = recorded({ fail: () => reply({ detail: `Invalid token ${token}` }, { status, headers }) })
  const { code, text } = await answer({ sentry })
  assert.equal(code, 2)
  assert.match(text.split("\n").at(-1), pattern)
}

{
  const sentry = recorded({
    fail: () => {
      throw new TypeError(`fetch failed for Bearer ${token}`)
    },
  })
  const { code, text } = await answer({ sentry })
  assert.equal(code, 2)
  assert.match(text, /could not reach Sentry for the project \(TypeError\)\. Run it again\./)
}

{
  const sentry = recorded()
  const { code, text } = await answer({
    sentry,
    args: { since: newest },
    live: serving(reverted),
    deployments: () => new Map(),
  })
  assert.equal(code, 0)
  assert.match(
    text,
    new RegExp(`the production API serves ${reverted.slice(0, 10)}, which does not contain ${newest.slice(0, 10)}`),
  )
  assert.match(
    text,
    new RegExp(`verdict  production does not serve ${newest.slice(0, 10)} yet\\. Run this again once it does\\.`),
  )
  assert.equal(sentry.asked.length, 0, "nothing is read from Sentry before production serves the commit")
}

{
  const sentry = recorded()
  const { code, text } = await answer({ sentry, args: parseErrorsArgs(["--since", side]) })
  assert.equal(code, 2)
  assert.match(text, /is not on origin\/main, so production never served it and no release names it/)
}

{
  const said = []
  const code = await whereErrors({
    args: { since },
    env: { AIRDESIGN_SENTRY_ORG: "acme-org" },
    git,
    reader: () => assert.fail("no read without a token"),
    deployments: () => new Map(),
    live: serving(newest),
    say: (text) => said.push(text),
  })
  assert.equal(code, 2)
  same(said, [
    "where errors: set AIRDESIGN_SENTRY_TOKEN, AIRDESIGN_SENTRY_PROJECT (a Sentry auth token with only the event:read and project:read scopes, the organisation slug and the project slug), then run it again.",
  ])
}

same(parseErrorsArgs(["--since", "ABCDEF1"]), { since: "abcdef1" })
assert.match(parseErrorsArgs([]).fault, /takes --since <commit>/)
assert.match(parseErrorsArgs(["--since", "abcdef1", "--token", "x"]).fault, /--token is not an argument/)
same(parseErrorsArgs(["--help"]), { help: true })

assert.equal(shownTitle({ metadata: { type: "Error", value: `${"x".repeat(100)}` } }), `Error: ${"x".repeat(80)}...`)
assert.equal(shownTitle({ title: "Script error." }), "Script error.")
assert.equal(topFrame({ entries: [{ type: "message" }] }), "no in-app frame")

{
  const statuses = {
    11: [{ state: "in_progress" }, { state: "success", created_at: "2026-12-11T07:00:00Z" }],
    12: [{ state: "failure", created_at: "2026-12-11T08:00:00Z" }],
  }
  const bot = { login: "railway-app[bot]" }
  const api = (route) => {
    if (route.includes("/statuses")) return statuses[/deployments\/(\d+)\//.exec(route)[1]]
    return [
      { id: 11, sha: since, environment: "airdesign / production", creator: bot },
      { id: 12, sha: broke, environment: "airdesign / production", creator: bot },
      { id: 13, sha: base, environment: "airdesign / production", creator: bot },
      { id: 14, sha: newest, environment: "airdesign / production", creator: { login: "someone" } },
    ]
  }
  same(
    [...deploymentsOf({ api, commits: range.commits })],
    [
      [since, "success"],
      [broke, "failure"],
    ],
  )
}

{
  const tool = fileURLToPath(new URL("./where.mjs", import.meta.url))
  const unset = spawnSync(process.execPath, [tool, "errors", "--since", since], {
    cwd: repo,
    encoding: "utf8",
    env: { PATH: process.env.PATH, HOME: process.env.HOME },
  })
  assert.equal(unset.status, 2)
  assert.match(
    unset.stdout,
    /^where errors: set AIRDESIGN_SENTRY_TOKEN, AIRDESIGN_SENTRY_ORG, AIRDESIGN_SENTRY_PROJECT/,
  )
  const child = fileURLToPath(new URL("./fixtures/sentry/child.mjs", import.meta.url))
  const run = spawnSync(process.execPath, [child, repo, since], {
    cwd: repo,
    encoding: "utf8",
    env: { PATH: process.env.PATH, HOME: process.env.HOME, ...env },
  })
  assert.equal(run.status, 2, run.stderr)
  const report = JSON.parse(run.stdout.split("\n").find((line) => line.startsWith("{")))
  assert.equal(report.argumentsHoldToken, false, "the child process's own arguments hold no token")
  assert.equal(report.tokenInEnvironment, true)
  assert.ok(!run.stdout.includes(token) && !run.stderr.includes(token))
}

fs.rmSync(repo, { recursive: true, force: true })
