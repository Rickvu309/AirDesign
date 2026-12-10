import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { versionStale } from "../regen/product-version.mjs"

export const changelogFile = "CHANGELOG.md"

export const groups = [
  { key: "people", heading: "For people" },
  { key: "agents", heading: "For agents" },
  { key: "selfHost", heading: "For people who run AirDesign themselves" },
  { key: "fixes", heading: "Fixes" },
]

const internalFiles = [
  /^(?:tooling|scripts|tests|specs|bench|docs|patches|fixtures)\//,
  /^\.(?:github|agents|claude)\//,
  /^[^/]+\.md$/,
  /^[^/]+\.(?:json|yaml|yml|ts|mts|mjs|cjs)$/,
  /^\.[^/]+$/,
  /\.(?:test|spec)\.[cm]?[jt]sx?$/,
  /\.rule\.md$/,
  /(?:^|\/)(?:pack\.yml|tsconfig[^/]*\.json|package\.json)$/,
  /(?:^|\/)(?:testing|fixtures|[a-z-]+-fixtures|gold|cards|verdicts)\//,
  /^packages\/catalog\/src\/product-version\.ts$/,
]

const areaFiles = [
  {
    key: "selfHost",
    files: [
      /^\.railway\//,
      /^apps\/api\/src\/(?:platform\/|start\.ts$|bootstrap\.ts$|instrument\.ts$)/,
      /(?:^|\/)migrations?\//,
      /^apps\/[^/]+\/worker\//,
      /(?:^|\/)(?:(?:[\w-]+\.)?Dockerfile|compose\.yaml|docker-compose[^/]*|wrangler\.[a-z]+)$/,
    ],
  },
  {
    key: "agents",
    files: [
      /^packages\/(?:agent|mcp|taste|skills|templates|kit|operations|tools|oauth)\//,
      /^apps\/api\/src\/(?:aira|mcp|oauth)/,
    ],
  },
]

const internalTitle =
  /^(?:Move|Split|Rename|Generate|Test|Measure|Judge|Prove|Record|Model|Sync|Stamp|Size|Bench|Retire|Fence|Verify|Catch|Revert)\b|\bpnpm\b|\b(?:tests?|lint|barrels?|mutation|unused|dead code|code nothing reaches|types used)\b/i
const fixTitle = /^(?:Fix|Repair|Restore|Stop)\b|^fix\b[^:]*:/
const fixBody = /\b(?:Fixes|Closes|Resolves) #\d+/i
const treeBody = /^!\[[^\]]*\]\(https:\/\/github\.com\/[^)]+\/releases\/download\/proof[^)]*\)/
const personTitle = /\b(?:a person|people|by hand|the editor|present mode|guest link|Home|Grid)\b/
const agentTitle =
  /^Refuse\b|\b(?:agents?|MCP|Aira|Claude|Codex|Gemini|ChatGPT|execute|findings?|refusals?|guides?|answers?)\b/i

export const internalFile = (file) => internalFiles.some((pattern) => pattern.test(file))

const areaOf = (file) => areaFiles.find(({ files }) => files.some((pattern) => pattern.test(file)))?.key ?? "people"

export const sortPull = ({ title, files, body }) => {
  const product = files.filter((file) => !internalFile(file))
  if (product.length === 0 || internalTitle.test(title)) return "internal"
  if (fixTitle.test(title) || fixBody.test(String(body ?? ""))) return "fixes"
  if (personTitle.test(title)) return "people"
  if (agentTitle.test(title)) return "agents"
  if (treeBody.test(String(body ?? "").trim())) return "people"
  const counts = new Map()
  for (const file of product) counts.set(areaOf(file), (counts.get(areaOf(file)) ?? 0) + 1)
  return ["people", "agents", "selfHost"].reduce((best, key) =>
    (counts.get(key) ?? 0) > (counts.get(best) ?? 0) ? key : best,
  )
}

export const secretShapes = [
  /\bsk-[A-Za-z0-9_-]{16,}/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[abpr]-[A-Za-z0-9-]{10,}/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  /(?=[A-Za-z0-9+/_-]*\d)(?=[A-Za-z0-9+/_-]*[A-Za-z])[A-Za-z0-9+/_-]{32,}/,
]

const separators = [
  /[  ]*[—―⸺⸻﹘][  ]*/gu,
  /[  ]+[‒–][  ]+/gu,
  /[  ]+--[  ]+/gu,
  /[  ]*[·‧∙⋅][  ]*/gu,
  /(?<=[\p{L}\p{N})\].,:;!?%])[  ]*•[  ]*/gu,
]

export const cleanTitle = (title, namesFirm = () => false) => {
  const text = String(title).trim()
  if (secretShapes.some((shape) => shape.test(text))) return { refused: "it carries a string shaped like a secret" }
  if (namesFirm(text)) return { refused: "it names a firm" }
  const unprefixed = text.replace(/^[a-z]+(?:\([^)]*\))?!?:\s*(.)/, (_, letter) => letter.toUpperCase())
  const stripped = separators.reduce((line, mark) => line.replace(mark, ", "), unprefixed).replace(/(?:, )+/g, ", ")
  const cleaned = stripped.replace(/\.$/, "").trim()
  return /[\p{L}\p{N}]/u.test(cleaned) ? { title: cleaned } : { refused: "it has no words" }
}

export const bump = (version, part) => {
  const found = /^(\d+)\.(\d+)\.(\d+)$/.exec(version)
  if (!found) throw new Error(`${version} is not a version of three numbers`)
  const [major, minor, patch] = found.slice(1).map(Number)
  if (part === "minor") return `${String(major)}.${String(minor + 1)}.0`
  if (part === "patch") return `${String(major)}.${String(minor)}.${String(patch + 1)}`
  throw new Error(`bump takes patch or minor, not ${String(part)}`)
}

export const repository = "Rickvu309/AirDesign"

const pullLink = (number) => `[#${String(number)}](https://github.com/${repository}/pull/${String(number)})`
const commitLink = (commit) => `[${commit}](https://github.com/${repository}/commit/${commit})`
const internalLine = (count) => `Also ${String(count)} changes to checks, tooling and tests.`
const counted = (count) => count.toLocaleString("en-US")
const mergedLink = `https://github.com/${repository}/pulls?q=is%3Apr+is%3Amerged`
const summaryLine = ({ through, counts }) =>
  `Everything merged into main up to ${commitLink(through)}, before the first public release: ${counted(counts.people)} changes for people, ${counted(counts.agents)} for agents, ${counted(counts.selfHost)} for people who run AirDesign themselves, ${counted(counts.fixes)} fixes and ${counted(counts.internal)} changes to checks, tooling and tests. Each one is a [merged pull request](${mergedLink}) in the repository.`

const listedSection = (release) =>
  [
    `## ${release.version} (${release.date})`,
    "",
    `Everything merged into main up to ${commitLink(release.through)}.`,
    "",
    ...(release.note === undefined ? [] : [release.note, ""]),
    ...groups.flatMap(({ key, heading }) =>
      (release.groups[key] ?? []).length === 0
        ? []
        : [
            `### ${heading}`,
            "",
            ...release.groups[key].map(({ number, title }) => `- ${title} (${pullLink(number)})`),
            "",
          ],
    ),
    ...(release.internal > 0 ? [internalLine(release.internal), ""] : []),
  ].join("\n")

export const renderSection = (release) =>
  release.counts
    ? [`## ${release.version} (${release.date})`, "", summaryLine(release), ""].join("\n")
    : listedSection(release)

export const renderChangelog = (versions) =>
  [
    "# Changelog",
    "",
    "Each version of AirDesign and the pull requests merged into it, newest first. `pnpm release` writes each section; do not edit this file by hand.",
    "",
    ...versions.map(renderSection),
  ]
    .join("\n")
    .replace(/\n+$/, "\n")

const sectionHead = /^## (\d+\.\d+\.\d+) \((\d{4}-\d{2}-\d{2})\)$/
const throughLine = /^Everything merged into main up to \[([0-9a-f]{7,40})\]\(/
const pullLine = /^- (.+) \(\[#(\d+)\]\(https:\/\/github\.com\/[^)]+\/pull\/\d+\)\)$/
const alsoLine = /^Also (\d+) changes to checks, tooling and tests\.$/
const noteLine = /^Released with(?:out)? .+$/
const summaryCounts =
  /, before the first public release: ([\d,]+) changes for people, ([\d,]+) for agents, ([\d,]+) for people who run AirDesign themselves, ([\d,]+) fixes and ([\d,]+) changes to checks, tooling and tests\. /

export const parseChangelog = (text) => {
  const versions = []
  let group
  for (const row of String(text).split("\n")) {
    const head = sectionHead.exec(row)
    if (head) {
      versions.push({ version: head[1], date: head[2], through: "", groups: {}, internal: 0 })
      group = undefined
      continue
    }
    const release = versions.at(-1)
    if (release === undefined) continue
    const through = throughLine.exec(row)
    if (through) release.through = through[1]
    const summary = summaryCounts.exec(row)
    if (summary) {
      const [people, agents, selfHost, fixes, internal] = summary
        .slice(1)
        .map((count) => Number(count.replaceAll(",", "")))
      release.counts = { people, agents, selfHost, fixes, internal }
    }
    const heading = groups.find(({ heading: name }) => row === `### ${name}`)
    if (heading) group = heading.key
    const pull = pullLine.exec(row)
    if (pull && group !== undefined) (release.groups[group] ??= []).push({ number: Number(pull[2]), title: pull[1] })
    if (noteLine.test(row)) release.note = row
    const also = alsoLine.exec(row)
    if (also) release.internal = Number(also[1])
  }
  return versions
}

export const readChangelog = (root) => {
  const file = path.join(root, changelogFile)
  return fs.existsSync(file) ? parseChangelog(fs.readFileSync(file, "utf8")) : []
}

export const changelogFaults = (root) => {
  const file = path.join(root, changelogFile)
  if (!fs.existsSync(file)) return [`${changelogFile} is missing; pnpm release writes it`]
  const text = fs.readFileSync(file, "utf8")
  const versions = parseChangelog(text)
  const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version
  const top = versions[0]
  const titles = versions.flatMap((release) => groups.flatMap(({ key }) => release.groups[key] ?? []))
  return [
    ...(top?.version === version
      ? []
      : [
          `the top section of ${changelogFile} is ${String(top?.version)} but package.json says ${version}; bump with pnpm release, never by hand`,
        ]),
    ...versionStale(root).map(({ file: stale, why }) => `${stale} ${why}; run pnpm regen --only product-version`),
    ...(text === renderChangelog(versions)
      ? []
      : [
          `${changelogFile} is not in the shape pnpm release writes; it was edited by hand. Put it back with git checkout origin/main -- ${changelogFile} and run pnpm release`,
        ]),
    ...titles.flatMap(({ number, title }) => {
      const cleaned = cleanTitle(title)
      if (cleaned.refused) return [`#${String(number)} in ${changelogFile}: ${cleaned.refused}`]
      return cleaned.title === title
        ? []
        : [
            `#${String(number)} in ${changelogFile} is not the title pnpm release cleans: a banned mark or a full stop is left in it`,
          ]
    }),
  ]
}

const self = fileURLToPath(import.meta.url)
if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const faults = changelogFaults(path.resolve(path.dirname(self), "../.."))
  for (const fault of faults) process.stderr.write(`changelog: ${fault}\n`)
  process.exitCode = faults.length === 0 ? 0 : 1
}
