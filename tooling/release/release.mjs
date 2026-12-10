import { execFileSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { writeVersion } from "../regen/product-version.mjs"
import { namesFirm } from "../source-checks/firm-names.mjs"
import {
  bump,
  changelogFile,
  cleanTitle,
  groups,
  readChangelog,
  renderChangelog,
  renderSection,
  sortPull,
} from "./changelog.mjs"
import { packPlugin, packReport } from "../licence/pack.mjs"
import { runtimeCheck } from "./runtime-pins.mjs"

export class ReleaseRefusal extends Error {}

const refuse = (message) => {
  throw new ReleaseRefusal(message)
}

const ictDate = (now) => new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10)

const runIn = (root) => (command, args) =>
  execFileSync(command, args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 1 << 28,
  }).trim()

const succeeds = (run, command, args) => {
  try {
    run(command, args)
    return true
  } catch {
    return false
  }
}

const searchCap = 1000

export const mergedSince = ({ run, through, head }) => {
  const commits = new Set(
    run("git", ["rev-list", `${through}..${head}`])
      .split("\n")
      .filter(Boolean),
  )
  if (commits.size === 0) return []
  const committed = Number(run("git", ["show", "-s", "--format=%ct", through]))
  const since = new Date((committed - 86_400) * 1000).toISOString().slice(0, 10)
  const listed = (() => {
    try {
      return run("gh", [
        "pr",
        "list",
        "--state",
        "merged",
        "--base",
        "main",
        "--limit",
        String(searchCap),
        "--search",
        `merged:>=${since}`,
        "--json",
        "number,title,mergeCommit,files,body",
      ])
    } catch (error) {
      return refuse(
        `gh could not list the merged pull requests (${
          String(error.stderr ?? error.message)
            .trim()
            .split("\n")[0]
        }); sign in with gh auth login and run it again`,
      )
    }
  })()
  const pulls = JSON.parse(listed)
  if (pulls.length >= searchCap)
    refuse(
      `GitHub's search returns at most ${String(searchCap)} pull requests and ${String(pulls.length)} came back since ${since}; release more often so each section holds fewer`,
    )
  return pulls
    .filter((pull) => commits.has(pull.mergeCommit?.oid ?? ""))
    .map((pull) => ({
      number: pull.number,
      title: pull.title,
      body: pull.body,
      files: pull.files.map((file) => file.path),
    }))
    .sort((a, b) => b.number - a.number)
}

export const sectionOf = ({ version, date, through, pulls, namesFirm, note }) => {
  const cleaned = pulls.map((pull) => ({ ...pull, cleaned: cleanTitle(pull.title, namesFirm) }))
  const refused = cleaned.filter((pull) => pull.cleaned.refused)
  if (refused.length > 0)
    refuse(
      [
        `${String(refused.length)} merged pull request titles cannot go into ${changelogFile}:`,
        ...refused.map(
          (pull) =>
            `  #${String(pull.number)}: ${pull.cleaned.refused}. Retitle it: gh pr edit ${String(pull.number)} --title "<new title>"`,
        ),
      ].join("\n"),
    )
  const sorted = cleaned.map((pull) => ({ number: pull.number, title: pull.cleaned.title, group: sortPull(pull) }))
  return {
    version,
    date,
    through,
    groups: Object.fromEntries(
      groups.map(({ key }) => [
        key,
        sorted.filter((pull) => pull.group === key).map(({ number, title }) => ({ number, title })),
      ]),
    ),
    internal: sorted.filter((pull) => pull.group === "internal").length,
    ...(note === undefined ? {} : { note }),
  }
}

const tagged = (run, tag) =>
  succeeds(run, "git", ["rev-parse", "-q", "--verify", `refs/tags/${tag}`]) ||
  run("git", ["ls-remote", "--tags", "origin", `refs/tags/${tag}`]) !== ""

export const release = ({ root, part, now, run = runIn(root), fetchPulls = mergedSince, namesFirm, note }) => {
  if (part !== "patch" && part !== "minor") refuse("name the part to bump: pnpm release patch, or pnpm release minor")
  if (run("git", ["status", "--porcelain"]) !== "")
    refuse(
      "the tree has changes that are not committed; commit them on your branch or start from a clean branch off origin/main",
    )
  const manifest = path.join(root, "package.json")
  const current = JSON.parse(fs.readFileSync(manifest, "utf8")).version
  const versions = readChangelog(root)
  const top = versions[0]
  if (top?.version !== current)
    refuse(
      `${changelogFile} has no section for ${current}, the version in package.json; restore it from origin/main before a release`,
    )
  const next = bump(current, part)
  if (tagged(run, `v${next}`))
    refuse(
      `v${next} is already tagged, but ${changelogFile} stops at ${current}; ask the lead which commit the tag names`,
    )
  const head = run("git", ["rev-parse", "HEAD"])
  if (!succeeds(run, "git", ["merge-base", "--is-ancestor", "HEAD", "origin/main"]))
    refuse("HEAD is not on origin/main; run git fetch origin && git switch -C <branch> origin/main first")
  const pulls = fetchPulls({ run, through: top.through, head })
  if (pulls.length === 0)
    refuse(`nothing was merged into main since ${current} at ${top.through}; there is nothing to release`)
  const section = sectionOf({ version: next, date: ictDate(now), through: head.slice(0, 10), pulls, namesFirm, note })
  const text = fs.readFileSync(manifest, "utf8")
  fs.writeFileSync(manifest, text.replace(`"version": "${current}"`, `"version": "${next}"`))
  writeVersion(root)
  fs.writeFileSync(path.join(root, changelogFile), renderChangelog([section, ...versions]))
  return { current, next, section }
}

export const nextSteps = ({ next, section }) => {
  const counts = groups
    .map(({ key, heading }) => `${heading}: ${String(section.groups[key].length)}`)
    .concat(`checks, tooling and tests: ${String(section.internal)}`)
    .join(", ")
  return [
    `Wrote ${next}: ${counts}.`,
    "",
    "Read the new section at the top of CHANGELOG.md, then land it:",
    `  git commit -am "Release ${next}"`,
    `  pnpm land --title "Release ${next}" --body-file <file>`,
    "",
    "Once it is merged, the lead tags the release commit and publishes it:",
    "  git fetch origin",
    `  git tag v${next} "$(git log origin/main -1 --format=%H -- CHANGELOG.md)"`,
    `  git push origin v${next}`,
    `  pnpm release notes ${next} > ~/tmp/release-notes-${next}.md`,
    `  gh release create v${next} --verify-tag --latest --title "AirDesign ${next}" --notes-file ~/tmp/release-notes-${next}.md`,
  ].join("\n")
}

export const notes = (root, version) => {
  const found = readChangelog(root).find((release) => release.version === version)
  if (found === undefined) refuse(`${changelogFile} has no section for ${version}`)
  return renderSection(found).split("\n").slice(2).join("\n")
}

export const staleReason = (args, namesFirm) => {
  const at = args.indexOf("--stale-runtime")
  if (at === -1) return undefined
  const cleaned = cleanTitle(args[at + 1] ?? "", namesFirm)
  if (cleaned.refused) refuse(`--stale-runtime needs the reason it goes into ${changelogFile} with: ${cleaned.refused}`)
  return cleaned.title
}

export const cut = async ({ root, args, now, fetch, namesFirm, run, fetchPulls, print = () => {} }) => {
  const reason = staleReason(args, namesFirm)
  const runtime = await runtimeCheck({ root, fetch, reason, refuse })
  for (const line of runtime.lines) print(line)
  return release({ root, part: args[0], now, namesFirm, note: runtime.note, run, fetchPulls })
}

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const root = path.resolve(path.dirname(self), "../..")
  const [part, version] = process.argv.slice(2)
  try {
    if (part === "notes") process.stdout.write(notes(root, version))
    else if (part === "pack") {
      if (version === undefined) refuse("name a folder for the dry run: pnpm release pack ~/tmp/airdesign-release")
      const packed = packPlugin({ root, out: path.resolve(version) })
      process.stdout.write(`${packReport(packed)}\n`)
      if (packed.faults.length > 0) process.exitCode = 1
    } else {
      const done = await cut({
        root,
        args: process.argv.slice(2),
        now: new Date(),
        namesFirm: namesFirm(),
        print: (line) => process.stdout.write(`${line}\n`),
      })
      process.stdout.write(`${nextSteps(done)}\n`)
    }
  } catch (error) {
    if (!(error instanceof ReleaseRefusal)) throw error
    process.stderr.write(`release: ${error.message}\n`)
    process.exitCode = 1
  }
}
