import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import {
  code,
  failingPairs,
  issueTitle,
  judgeProof,
  reportGreen,
  reportRed,
  rerunLimit,
  rerunLine,
} from "./block-proof-red.mjs"

const same = (name, actual, expected) => assert.deepEqual(actual, expected, name)

const results = [
  {
    name: "context-map",
    boxes: [
      { box: "Input", status: "PASS", evidence: "quiet" },
      { box: "Sizes", status: "FAIL", evidence: "far tag 27 px outside at 1230 wide" },
      { box: "Views", status: "NOT RUN", evidence: "not run for many blocks" },
    ],
  },
  {
    name: "gap-analysis",
    boxes: [{ box: "Old decks", status: "FAIL", evidence: '"39 min" against "Current 42 min"' }],
  },
  { name: "agenda", boxes: [{ box: "Sizes", status: "PASS", evidence: "quiet" }] },
]
const failing = failingPairs(results)
same("each FAIL box is one failure and a box that could not run is none", failing, [
  { block: "context-map", box: "Sizes", evidence: "far tag 27 px outside at 1230 wide" },
  { block: "gap-analysis", box: "Old decks", evidence: '"39 min" against "Current 42 min"' },
])
same(
  "the rerun line names the block and the box",
  rerunLine(failing[1]),
  'pnpm prove --block gap-analysis --only "Old decks"',
)

const always = (answer) => () => answer
same(
  "a failure that fails again and passes before the push is this push's own",
  judgeProof({ failing, again: always("fails"), earlier: always("passes") }).action,
  "revert",
)
same(
  "a failure that passes when run again is a flake",
  judgeProof({ failing, again: always("passes"), earlier: always("fails") }).action,
  "none",
)
same(
  "a failure that also fails before the push belongs to an earlier push",
  judgeProof({ failing, again: always("fails"), earlier: always("fails") }).action,
  "still-red",
)
same(
  "a rerun that could not run asks a person to look",
  judgeProof({ failing, again: always("fails"), earlier: always("unclear") }).action,
  "look",
)
const many = Array.from({ length: rerunLimit + 3 }, (_, at) => ({
  block: `b${String(at)}`,
  box: "Sizes",
  evidence: "x",
}))
let reruns = 0
const counted = judgeProof({
  failing: many,
  again: () => {
    reruns += 1
    return "fails"
  },
  earlier: always("passes"),
})
same("a wide failure reruns only the first few", [reruns, counted.action], [rerunLimit, "revert"])

const fakeGithub = ({ open }) => {
  const calls = []
  const gh = (args, input) => {
    calls.push({ args, input })
    if (args[0] === "issue" && args[1] === "list") {
      assert.ok(args.includes(`"${issueTitle}" in:title`), "the bot reads only its own issue")
      return { status: 0, stdout: open === undefined ? "" : `${String(open)}\n`, stderr: "" }
    }
    return { status: 0, stdout: "", stderr: "" }
  }
  return { gh, calls }
}
const said = []
const base = {
  repository: "owner/repo",
  failing,
  sha: "8db4aee5150000000000000000000000000000aa",
  before: "750788e8aa0000000000000000000000000000bb",
  pull: 3252,
  runUrl: "https://github.com/owner/repo/actions/runs/1",
  say: (line) => said.push(line),
}

{
  const { gh, calls } = fakeGithub({})
  const done = reportRed({ ...base, gh, again: always("fails"), earlier: always("passes") })
  const created = calls.find((call) => call.args[1] === "create")
  same("a real failure opens the bot's issue", created?.args.slice(0, 6), [
    "issue",
    "create",
    "--repo",
    "owner/repo",
    "--title",
    issueTitle,
  ])
  for (const fact of [
    "8db4aee51 from pull request 3252",
    "git revert --no-edit 750788e8a..8db4aee51",
    'pnpm prove --block context-map --only "Sizes"',
    'pnpm prove --block gap-analysis --only "Old decks"',
    "far tag 27 px outside at 1230 wide",
    base.runUrl,
  ])
    assert.ok(done.body.includes(fact), `the issue names ${fact}`)
}
{
  const { gh, calls } = fakeGithub({ open: 41 })
  reportRed({ ...base, gh, again: always("fails"), earlier: always("passes") })
  same(
    "a second real failure comments on the open issue",
    calls.filter((call) => call.args[1] !== "list").map((call) => call.args.slice(0, 3)),
    [["issue", "comment", "41"]],
  )
}
{
  const { gh, calls } = fakeGithub({})
  reportRed({ ...base, gh, again: always("passes"), earlier: always("passes") })
  same("a flake posts nothing and reads no issue", calls, [])
}
{
  const { gh, calls } = fakeGithub({ open: 41 })
  reportRed({ ...base, gh, again: always("fails"), earlier: always("fails") })
  same(
    "an old failure already on the open issue posts nothing more",
    calls.filter((call) => call.args[1] !== "list"),
    [],
  )
}
{
  const { gh, calls } = fakeGithub({ open: 41 })
  reportGreen({ ...base, gh })
  same(
    "a green proof closes the bot's issue",
    calls.filter((call) => call.args[1] !== "list").map((call) => call.args.slice(0, 3)),
    [["issue", "close", "41"]],
  )
}

{
  const hostile = {
    block: "chart`@owner",
    box: "Sizes",
    evidence: 'label "@owner ``$(touch /tmp/x)``"\nlies 3 px outside <b>',
  }
  const { gh } = fakeGithub({})
  const done = reportRed({ ...base, failing: [hostile], gh, again: always("fails"), earlier: always("passes") })
  const bare = done.body.replaceAll(/(`+) .*? \1/g, "")
  same(
    "text from a block or its fault reaches the issue only inside code, on one line, so it mentions no one",
    [bare.includes("@"), bare.includes("$("), done.body.split("\n").filter((line) => line.startsWith("- ")).length],
    [false, false, 1],
  )
  same("a code span outlasts every backtick run in its text", code("a ``b` c"), "``` a ``b` c ```")
}

{
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")
  const read = (file) => readFileSync(path.join(root, file), "utf8")
  const sources = [
    ...readdirSync(path.join(root, ".github/workflows")).map((file) => read(`.github/workflows/${file}`)),
    read("tooling/red-main/red-main.sh"),
  ].join("\n")
  const others = [
    ...[...sources.matchAll(/"([^"$]+)" in:title/g)].map((match) => match[1]),
    ...[...sources.matchAll(/RED_TITLE(?::-|: )([^}\n"]+)/g)].map((match) => match[1].trim()),
  ].filter((title) => title !== issueTitle)
  const words = (title) =>
    title
      .toLowerCase()
      .split(/\s+/)
      .filter((word) => !["is", "or", "on", "a", "the"].includes(word))
  const finds = (search, title) => words(search).every((word) => words(title).includes(word))
  same(
    "GitHub's title search ignores word order, so no other bot's search finds this issue and this search finds none of theirs",
    [others.length > 3, others.filter((other) => finds(other, issueTitle) || finds(issueTitle, other))],
    [true, []],
  )
}
