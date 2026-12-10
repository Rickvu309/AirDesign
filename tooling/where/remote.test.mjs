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
  asked.push(args.join(" "))
  return { status: 0, stdout: JSON.stringify(pulls), stderr: "" }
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
  "the lookup asks GitHub whose repository each pull request comes from",
  asked.every((line) => line.includes("isCrossRepository") && !line.endsWith("--limit 1")),
  true,
)
