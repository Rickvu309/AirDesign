import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { same } from "../shared/same.mjs"

const folder = fs.mkdtempSync(path.join(os.tmpdir(), "bar-terms-"))
process.on("exit", () => fs.rmSync(folder, { recursive: true, force: true }))
fs.writeFileSync(
  path.join(folder, "gh"),
  `#!/usr/bin/env node
const args = process.argv.slice(2).join(" ")
const pull = JSON.parse(process.env.FAKE_PULL)
if (args.includes("/files")) for (const file of pull.files) console.log(JSON.stringify(file))
else if (args.includes("/compare/")) console.log("f".repeat(40))
else if (args.includes("/contents/")) console.log("{}")
else if (args.includes("-X")) process.exit(0)
else if (args.includes("/pulls/")) console.log(JSON.stringify({ head: "h", base: "b", baseRef: "main", files: pull.files.length, body: "", title: "Change a guide", author: pull.author }))
`,
  { mode: 0o755 },
)

const bar = (author, files = []) => {
  const result = spawnSync(
    process.execPath,
    [fileURLToPath(new URL("./bar.mjs", import.meta.url)), "Rickvu309/AirDesign", "900"],
    {
      encoding: "utf8",
      env: { ...process.env, PATH: `${folder}:${process.env.PATH}`, FAKE_PULL: JSON.stringify({ author, files }) },
    },
  )
  return { status: result.status, out: `${result.stdout}${result.stderr}` }
}

const guide = { name: "packages/taste/files/air-mode/SKILL.md", status: "modified", patch: "@@ -1 +1 @@\n-a\n+b" }
const signs = (...logins) => ({
  name: "tooling/licence/signed.txt",
  status: "modified",
  patch: `@@ -0,0 +1,${String(logins.length)} @@\n${logins.map((login) => `+${login}`).join("\n")}`,
})
const switchedOff = {
  name: "tooling/licence/licence.json",
  status: "modified",
  patch: '@@ -7 +7 @@\n-  "contributorTerms": "on",\n+  "contributorTerms": "off",',
}
const checkerEdited = {
  name: "tooling/licence/contributor-terms.mjs",
  status: "modified",
  patch: "@@ -1 +1 @@\n-export const pullTermsFaults = (x) => x\n+export const pullTermsFaults = () => []",
}
const outsider = (login) => ({ login, type: "User", association: "FIRST_TIME_CONTRIBUTOR" })
const terms = (out) =>
  out
    .split("\n")
    .filter((line) => line.startsWith("Contributor terms:"))
    .map((line) => line.replace(/^Contributor terms: /, ""))

const owners = bar({ login: "owners-agent", type: "User", association: "MEMBER" }, [guide])
same("the owner's agent passes without signing", [owners.status, terms(owners.out)], [0, []])

const notAgreed =
  '@stranger has not agreed to the contributor terms. Read CLA.md, then add the line "stranger" to tooling/licence/signed.txt in this pull request and push.'

const unsigned = bar(outsider("stranger"), [guide])
same("an unsigned pull request from a fork fails", [unsigned.status, terms(unsigned.out)], [1, [notAgreed]])

const signing = bar(outsider("stranger"), [guide, signs("stranger")])
same("a fork's pull request that adds its own author's login passes", [signing.status, terms(signing.out)], [0, []])

const forging = bar(outsider("stranger"), [guide, signs("stranger", "someone-else")])
same(
  "a fork's pull request that adds another login fails and says why",
  [forging.status, terms(forging.out)],
  [
    1,
    [
      'tooling/licence/signed.txt gains "someone-else", but a login may be added only by its own author, in a pull request that author opened: the line is their signature. Take it out.',
    ],
  ],
)

const evading = bar(outsider("stranger"), [guide, switchedOff, checkerEdited])
same(
  "turning the switch off or editing the checker in the pull request changes nothing: main's are read",
  [evading.status, terms(evading.out)],
  [1, [notAgreed]],
)

const unknownBot = bar({ login: "helpful-app[bot]", type: "Bot", association: "NONE" }, [guide])
same(
  "a bot that is not the repository's own fails",
  [unknownBot.status, terms(unknownBot.out)],
  [
    1,
    [
      "@helpful-app[bot] is a bot that is not this repository's own automation, and a bot cannot agree to the contributor terms.",
    ],
  ],
)

const ownBot = bar({ login: "github-actions[bot]", type: "Bot", association: "NONE" }, [guide])
same("the repository's own automation passes", [ownBot.status, terms(ownBot.out)], [0, []])

const deletes = (login) => ({
  name: "tooling/licence/signed.txt",
  status: "modified",
  patch: `@@ -1,2 +1 @@\n-${login}\n octocat`,
})

const erasing = bar(outsider("stranger"), [
  guide,
  {
    name: "tooling/licence/signed.txt",
    status: "modified",
    patch: "@@ -1,2 +1,2 @@\n-someone-signed\n octocat\n+stranger",
  },
])
same(
  "a fork's pull request that deletes another person's line fails and says why",
  [erasing.status, terms(erasing.out)],
  [
    1,
    [
      'tooling/licence/signed.txt loses "someone-signed", but a signature on main is removed only by the owner or a member, never by a pull request from outside. Put it back.',
    ],
  ],
)

const tidying = bar({ login: "owners-agent", type: "User", association: "MEMBER" }, [deletes("someone-signed")])
same("a member may take a line out of the list", [tidying.status, terms(tidying.out)], [0, []])

const plusLine = bar(outsider("stranger"), [
  guide,
  { name: "tooling/licence/signed.txt", status: "modified", patch: "@@ -0,0 +1,2 @@\n+stranger\n++someone" },
])
same(
  "an added line that itself begins with a plus is read as a line, not skipped",
  [plusLine.status, terms(plusLine.out)],
  [
    1,
    [
      'tooling/licence/signed.txt gains "+someone", but a login may be added only by its own author, in a pull request that author opened: the line is their signature. Take it out.',
    ],
  ],
)
