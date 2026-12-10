import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { agreementFaults, pullTermsFaults, signedLogins } from "./contributor-terms.mjs"

const on = { state: "on", signed: signedLogins("octocat\n  Hubot \n") }
const user = (login, association = "FIRST_TIME_CONTRIBUTOR") => ({ login, type: "User", association })
const guide = { name: "packages/taste/files/air-mode/SKILL.md", status: "modified", patch: "@@ -1 +1 @@\n-a\n+b" }
const listAdds = (...logins) => ({
  name: "tooling/licence/signed.txt",
  status: "modified",
  patch: `@@ -1 +1,${String(logins.length + 1)} @@\n octocat\n${logins.map((login) => `+${login}`).join("\n")}`,
})

test("switched off on main, no pull request is asked anything", () => {
  assert.deepEqual(pullTermsFaults({ ...on, state: "off", author: user("stranger"), listed: [guide] }), [])
})

test("an author whose login is on main's list passes, whatever the case", () => {
  assert.deepEqual(pullTermsFaults({ ...on, author: user("OctoCat"), listed: [guide] }), [])
  assert.deepEqual(pullTermsFaults({ ...on, author: user("hubot", "CONTRIBUTOR"), listed: [guide] }), [])
})

test("a first-time author passes by adding exactly their own login in the same pull request", () => {
  assert.deepEqual(pullTermsFaults({ ...on, author: user("newcomer"), listed: [guide, listAdds("newcomer")] }), [])
  assert.match(
    pullTermsFaults({ ...on, author: user("newcomer"), listed: [guide, listAdds("newcomer please")] }).join("\n"),
    /gains "newcomer please"[\s\S]*@newcomer has not agreed/,
  )
})

test("adding anyone else's login fails, even for an insider", () => {
  const faults = pullTermsFaults({ ...on, author: user("owners-agent", "MEMBER"), listed: [listAdds("someone")] })
  assert.equal(faults.length, 1)
  assert.match(faults[0], /gains "someone", but a login may be added only by its own author/)
})

test("removing or renaming the list fails", () => {
  const removed = { name: "tooling/licence/signed.txt", status: "removed", patch: "@@ -1 +0,0 @@\n-octocat" }
  assert.match(
    pullTermsFaults({ ...on, author: user("octocat"), listed: [removed] }).join("\n"),
    /may only gain lines in a pull request, and this one removed it/,
  )
})

test("the owner, members and collaborators are not asked", () => {
  for (const association of ["OWNER", "MEMBER", "COLLABORATOR"])
    assert.deepEqual(pullTermsFaults({ ...on, author: user("insider", association), listed: [guide] }), [])
})

test("only the repository's own automation is an exempt bot", () => {
  const bot = (login) => ({ login, type: "Bot", association: "NONE" })
  assert.deepEqual(pullTermsFaults({ ...on, author: bot("github-actions[bot]"), listed: [guide] }), [])
  assert.match(
    pullTermsFaults({ ...on, author: bot("any-app[bot]"), listed: [guide] })[0],
    /not this repository's own automation/,
  )
})

test("a pull request with no author named is refused, never passed", () => {
  assert.match(pullTermsFaults({ ...on, author: undefined, listed: [guide] })[0], /named no author/)
})

test("switched on, ci refuses until CLA.md exists", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "terms-"))
  assert.match(agreementFaults(root, "on")[0], /CLA\.md is missing/)
  assert.deepEqual(agreementFaults(root, "off"), [])
  fs.writeFileSync(path.join(root, "CLA.md"), "The agreement.\n")
  assert.deepEqual(agreementFaults(root, "on"), [])
})
