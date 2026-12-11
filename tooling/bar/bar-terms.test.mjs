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
const switchedOn = {
  name: "tooling/licence/licence.json",
  status: "modified",
  patch: '@@ -7 +7 @@\n-  "contributorTerms": "off",\n+  "contributorTerms": "on",',
}
const checkerEdited = {
  name: "tooling/licence/contributor-terms.mjs",
  status: "modified",
  patch: '@@ -1 +1 @@\n-export const pullTermsFaults = (x) => x\n+export const pullTermsFaults = () => ["no"]',
}
const outsider = (login) => ({ login, type: "User", association: "FIRST_TIME_CONTRIBUTOR" })
const terms = (out) =>
  out
    .split("\n")
    .filter((line) => line.startsWith("Contributor terms:"))
    .map((line) => line.replace(/^Contributor terms: /, ""))

const stranger = bar(outsider("stranger"), [guide])
same("with terms off on main, an outside author is not asked to sign", [stranger.status, terms(stranger.out)], [0, []])

const owners = bar({ login: "owners-agent", type: "User", association: "MEMBER" }, [guide])
same("the owner's agent passes", [owners.status, terms(owners.out)], [0, []])

const ownBot = bar({ login: "github-actions[bot]", type: "Bot", association: "NONE" }, [guide])
same("the repository's own automation passes", [ownBot.status, terms(ownBot.out)], [0, []])

const otherBot = bar({ login: "helpful-app[bot]", type: "Bot", association: "NONE" }, [guide])
same("another bot is not asked either", [otherBot.status, terms(otherBot.out)], [0, []])

const switching = bar(outsider("stranger"), [guide, switchedOn, checkerEdited])
same(
  "a pull request that switches the terms on or edits the checker is judged by main's, which are off",
  [switching.status, terms(switching.out)],
  [0, []],
)
