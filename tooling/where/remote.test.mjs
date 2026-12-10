import { same } from "../shared/same.mjs"
import { findPull } from "./remote.mjs"

const pull = (fields) => ({
  number: 41,
  url: "https://github.com/Owner/AirDesign/pull/41",
  title: "Draw the stage columns",
  state: "OPEN",
  headRefOid: "a".repeat(40),
  headRefName: "stage-columns",
  createdAt: "2026-12-05T02:00:00Z",
  closedAt: null,
  mergedAt: null,
  mergeable: "MERGEABLE",
  isCrossRepository: false,
  ...fields,
})
const asked = []
const gh = (pulls) => (args) => {
  const said = args.join(" ")
  asked.push(said)
  const viewed = /^pr view (\d+)/.exec(said)?.[1]
  const answer = viewed === undefined ? pulls : pulls.find((each) => String(each.number) === viewed)
  return { status: 0, stdout: JSON.stringify(answer), stderr: "" }
}

same(
  "a branch's pull request is the one from this repository, never a fork's newer one with the same branch name",
  findPull({
    gh: gh([pull({ number: 77, headRefOid: "c".repeat(40), isCrossRepository: true }), pull()]),
    repository: "Owner/AirDesign",
    branch: "stage-columns",
  })?.number,
  41,
)
same(
  "a branch only a fork's pull request names has no pull request here",
  findPull({ gh: gh([pull({ number: 77, isCrossRepository: true })]), repository: "Owner/AirDesign", branch: "x" }),
  undefined,
)
same(
  "the lookup asks GitHub only for pull requests whose head is in this repository's owner, so no number of forks can push it off a page",
  asked.filter((line) => line.startsWith("api ")).map((line) => line.split(" ")[1].split("&")[0]),
  ["repos/Owner/AirDesign/pulls?head=Owner%3Astage-columns", "repos/Owner/AirDesign/pulls?head=Owner%3Ax"],
)
same(
  "then it reads the one it found by number, so the answer carries what only one pull request's view has",
  asked.filter((line) => line.startsWith("pr view")).map((line) => line.split(" ").slice(0, 3).join(" ")),
  ["pr view 41"],
)
