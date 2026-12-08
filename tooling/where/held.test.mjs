import { same } from "../../scripts/same.mjs"
import { heldPull, unlessHeld } from "./held.mjs"
import { findPull } from "./remote.mjs"
import { verdict } from "./report.mjs"

const pull = (fields = {}) => ({
  number: 41,
  state: "OPEN",
  isDraft: false,
  title: "Move the chrome",
  body: "",
  ...fields,
})
const draft = heldPull(pull({ isDraft: true }))
const kept = heldPull(pull({ body: "Proof only. Do not merge." }))

same("an open pull request that may merge is not held", heldPull(pull({ body: "Merge after 2902." })), undefined)
same("a closed draft is not held", heldPull(pull({ isDraft: true, state: "CLOSED" })), undefined)
same(
  "a draft says how to make it ready",
  draft,
  "pull request 41 is a draft, so it does not land. When it should merge: gh pr ready 41",
)
same(
  "a title or body that says not for merge holds it for its owner",
  [kept, heldPull(pull({ title: "Not for merge: proof of the move" }))],
  [
    "pull request 41 says it is not for merge, so it does not land. It waits for its owner",
    "pull request 41 says it is not for merge, so it does not land. It waits for its owner",
  ],
)
same(
  "a hold opens the title or a sentence, in any casing, spaced or hyphenated",
  [
    "DO NOT MERGE: probe",
    "[Do-Not-Merge] probe",
    "Don’t merge",
    "Proof of the move. NOT FOR MERGE",
    "Proof run, not for merge",
    "Proof run — do not merge",
  ].map((title) => heldPull(pull({ title })) !== undefined),
  [true, true, true, true, true, true],
)
same(
  "a sentence that only mentions merging does not hold a pull request meant to land",
  [
    heldPull(pull({ body: "We do not merge the two lists." })),
    heldPull(pull({ body: "prove and where print no pnpm land when the body says not for merge / do not merge." })),
    heldPull(pull({ title: "Keep slide groups that do not merge" })),
  ],
  [undefined, undefined, undefined],
)
same("a next step without pnpm land stays", unlessHeld("pnpm where --wait", draft), "pnpm where --wait")
same(
  "a fix keeps its first part and drops pnpm land",
  unlessHeld("fix a.test.ts: adds, then pnpm gate && pnpm land", draft),
  "fix a.test.ts: adds, then pnpm gate. Pull request 41 is a draft, so it does not land. When it should merge: gh pr ready 41",
)
same("a lone pnpm land becomes the hold", unlessHeld("pnpm land (it takes the one fresh run)", kept), kept)

const green = { state: "green", id: 900 }
same(
  "where names pnpm land on green ci only when the pull request may merge",
  [
    verdict({ pull: { state: "OPEN" }, ci: green }).next,
    verdict({ pull: { state: "OPEN", held: kept }, ci: green }).next,
  ],
  ["ci is green. pnpm land merges it", `ci is green. ${kept[0].toUpperCase()}${kept.slice(1)}`],
)

const asked = []
const gh = (args) => {
  asked.push(args.join(" "))
  return { status: 0, stdout: JSON.stringify(pull({ isDraft: true, headRefOid: "a", headRefName: "b" })), stderr: "" }
}
same(
  "where asks GitHub whether the pull request is a draft and what it says",
  [findPull({ gh, repository: "Owner/AirDesign", number: 41 }).held, asked[0].includes("isDraft,body")],
  [draft, true],
)
