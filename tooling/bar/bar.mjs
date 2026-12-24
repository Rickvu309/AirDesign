import { execFileSync } from "node:child_process"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { areasOf } from "./areas.mjs"
import { judges, lowerings, netLines, patchLines } from "./bar-files.mjs"
import { goldLowerings } from "./bar-gold.mjs"
import { githubPictures } from "./branch-picture.mjs"
import { beforeAfterLabel, beforeAfterLine, beforeAfterNeed, seen } from "./before-after.mjs"
import { workingTree } from "../gate/checked.mjs"
import { barSigned, commentsArgs, commentsFrom, countersignFor } from "./countersign.mjs"
import { ghApi, readWithRetry } from "../shared/github-read.mjs"
import { bodyFaults, githubOffBranch } from "./pr-body.mjs"
import { baseFault } from "../land-pull/pull-base.mjs"
import { measuredLive } from "../check/metrics.mjs"
import { titleVerdict } from "../shared/title.mjs"
import { mainTerms, pullTermsFaults } from "../licence/contributor-terms.mjs"

const withoutReferences = (tsconfig) => JSON.stringify({ ...tsconfig, references: undefined })

export const sameButReferences = (left, right) =>
  left !== undefined && right !== undefined && withoutReferences(left) === withoutReferences(right)

export const onlyAddsReferences = (base, head) =>
  sameButReferences(base, head) &&
  (base.references ?? []).every((kept) => (head.references ?? []).some((each) => each.path === kept.path))

export const newPackageFile = (file, name) =>
  file.status === "added" && new RegExp(`^packages/[a-z0-9-]+/${name.replace(".", "\\.")}$`).test(file.name)

export const packageFile = (file) => file === "package.json" || file.endsWith("/package.json")

const finite = (value) => typeof value === "number" && Number.isFinite(value)
const keysOf = (metric) =>
  metric !== null && typeof metric === "object" && !Array.isArray(metric)
    ? Object.keys(metric)
        .filter((key) => key !== "better")
        .sort()
        .join()
    : ""
const timed = (metric) => keysOf(metric) === "limit" && finite(metric.limit)
const counted = (metric) => keysOf(metric) === "goal,now" && finite(metric.now) && finite(metric.goal)
const measured = (metric) => keysOf(metric) === "goal" && finite(metric.goal)

const metricsFile = "metrics.json"
export const oldMetricsFile = "sticks.json"

export const oldMetricNames = {
  "known faults": "known-failures",
  "check seconds": "ci-duration",
}

export const metricsFrom = (read) => {
  const metrics = read(metricsFile)
  if (metrics !== undefined) return metrics
  const old = read(oldMetricsFile)
  if (old === undefined) return undefined
  return Object.fromEntries(Object.entries(old).map(([name, metric]) => [oldMetricNames[name] ?? name, metric]))
}

const directionOf = (before, after) => ((before.better ?? after.better) === "lower" ? -1 : 1)

const measuredReason = (name, before, after) => {
  if (!measured(after)) {
    return `The metric ${name} is measured on each run, so it must be only a goal, as a number.`
  }
  if (before === undefined) return undefined
  if (timed(before)) return `The metric ${name} stopped being a limit.`
  return before.goal === after.goal ? undefined : `The goal of ${name} went from ${before.goal} to ${after.goal}.`
}

const metricReason = (name, before, after) => {
  if (after === undefined) return `The metric ${name} was removed.`
  if (measuredLive.has(name)) return measuredReason(name, before, after)
  if (!timed(after) && !counted(after)) {
    return `The metric ${name} must be only a limit, or only now and goal, as numbers.`
  }
  if (before === undefined) return undefined
  if (timed(before)) {
    if (!timed(after)) return `The metric ${name} stopped being a limit.`
    return after.limit <= before.limit ? undefined : `The limit of ${name} went from ${before.limit} to ${after.limit}.`
  }
  if (!counted(after)) return `The metric ${name} stopped being a count with a goal.`
  if (before.better !== undefined && after.better !== before.better) {
    return `The direction of ${name} went from ${before.better} to ${after.better}.`
  }
  const direction = directionOf(before, after)
  const ahead = before.goal - before.now
  const metGoal = ahead !== 0 || (after.now - after.goal) * direction >= 0
  const harder = direction * (after.goal - before.goal) > 0 && metGoal
  if (harder) {
    return (after.now - before.now) * direction >= 0
      ? undefined
      : `${name} went from ${before.now} to ${after.now}, away from its goal of ${before.goal}.`
  }
  if (after.goal !== before.goal) return `The goal of ${name} went from ${before.goal} to ${after.goal}.`
  const closer = Math.abs(after.now - after.goal) <= Math.abs(before.now - before.goal)
  const sameSide = (after.now - after.goal) * (before.now - before.goal) >= 0
  return closer && sameSide
    ? undefined
    : `${name} went from ${before.now} to ${after.now}, away from its goal of ${before.goal}.`
}

export const ownerReasons = ({ baseMetrics, headMetrics, changedFiles, changedScripts, lowered = [] }) => {
  const reasons = []
  for (const name of new Set([...Object.keys(baseMetrics), ...Object.keys(headMetrics)])) {
    const text = metricReason(name, baseMetrics[name], headMetrics[name])
    if (text !== undefined) reasons.push({ about: `metric ${name}`, text, lowers: true })
  }
  for (const { file, text, refused = false } of lowered) {
    reasons.push({ about: `file ${file}`, text, lowers: true, refused })
  }
  for (const file of changedFiles.filter(judges)) {
    reasons.push({ about: `file ${file}`, text: `${file} decides what ci checks.`, lowers: false })
  }
  for (const file of changedScripts) {
    reasons.push({
      about: `scripts ${file}`,
      text: `The scripts in ${file} changed, and they are what ci runs.`,
      lowers: false,
    })
  }
  return reasons
}

export const verdict = ({ reasons }) => {
  if (reasons.length === 0) {
    return { listed: false, lowers: false, refused: false, lines: ["Nothing here touches the bar."] }
  }
  const lowering = reasons.filter((reason) => reason.lowers)
  return {
    listed: true,
    lowers: lowering.length > 0,
    refused: lowering.some((reason) => reason.refused),
    lines: [
      ...lowering.map((reason) => `${reason.refused ? "Refused" : "Lowers the bar"}: ${reason.text}`),
      ...reasons.filter((reason) => !reason.lowers).map((reason) => `Listed for the owner: ${reason.text}`),
    ],
  }
}

export const labelsFor = (result) => [
  ...(result.listed ? ["changes-ci"] : []),
  ...(result.lowers ? ["lowers-the-bar"] : []),
]

export const longTitleLabel = "long-title"

export const labelChanges = ({ result, shown, changedFiles, title }) => {
  const long = titleVerdict(title) !== undefined
  return {
    add: [
      ...labelsFor(result),
      ...areasOf(changedFiles),
      ...(shown.needed ? [beforeAfterLabel] : []),
      ...(long ? [longTitleLabel] : []),
    ],
    remove: [...(shown.needed ? [] : [beforeAfterLabel]), ...(long ? [] : [longTitleLabel])],
  }
}

const github = readWithRetry({ run: ghApi })

const rows = (endpoint, shape, api = github) =>
  api(["--paginate", endpoint, "--jq", `.[] | ${shape} | @json`])
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => JSON.parse(line))

const missing = (error) => String(error.stderr ?? error.message).includes("HTTP 404")

export const contents = (repository, sha, file) =>
  `repos/${repository}/contents/${file.split("/").map(encodeURIComponent).join("/")}?ref=${sha}`

const escapeFlag = "--allow-escape-sequences"

export const rawFlags = (help) => (help.includes(escapeFlag) ? [escapeFlag] : [])

let flagsRead
const ghRawFlags = () => (flagsRead ??= rawFlags(ghApi(["--help"])))

export const githubText =
  (repository, api = github, flags = ghRawFlags) =>
  (sha, file) => {
    try {
      return api([contents(repository, sha, file), "-H", "Accept: application/vnd.github.raw", ...flags()])
    } catch (error) {
      if (missing(error)) return undefined
      throw error
    }
  }

export const printable = (line) =>
  line.replace(
    /[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g,
    (mark) => `\\u${mark.charCodeAt(0).toString(16).padStart(4, "0")}`,
  )

const jsonFrom = (text) => (sha, file) => {
  try {
    return JSON.parse(text(sha, file))
  } catch {
    return undefined
  }
}

const scriptsChanged = (before = {}, after = {}) => Object.keys(before).some((name) => before[name] !== after[name])

const scriptsAt = (json, sha, file) => JSON.stringify(json(sha, file)?.scripts ?? {})

const reader = (text, fork, head) => (file) => ({
  get base() {
    return file.status === "added" ? undefined : text(fork, file.before ?? file.name)
  },
  get head() {
    return file.status === "removed" ? undefined : text(head, file.name)
  },
  get lines() {
    return file.patch == null ? netLines(this.base, this.head) : patchLines(file.patch)
  },
})

const metricsAt = (json, sha) => metricsFrom((file) => json(sha, file))

const remembered = (text) => {
  const seen = new Map()
  return (sha, file) => {
    const key = `${sha}:${file}`
    if (!seen.has(key)) seen.set(key, text(sha, file))
    return seen.get(key)
  }
}

export const readReasons = ({ text: read, fork, head, listed }) => {
  const text = remembered(read)
  const json = jsonFrom(text)
  const changedFiles = listed.flatMap((file) => [file.name, file.before].filter((name) => name != null))
  const baseMetrics = metricsAt(json, fork)
  if (baseMetrics === undefined) throw new Error("metrics.json could not be read where this branch left main.")
  const modelPackage = "packages/doom"
  const generated = new Set()
  for (const file of listed) {
    const model = `${modelPackage}/${file.name.slice(file.name.lastIndexOf("/") + 1)}`
    if (newPackageFile(file, "tsconfig.json") && sameButReferences(json(head, file.name), json(fork, model))) {
      generated.add(file.name)
    }
    if (newPackageFile(file, "package.json") && scriptsAt(json, head, file.name) === scriptsAt(json, fork, model)) {
      generated.add(file.name)
    }
    if (
      file.name === "tsconfig.json" &&
      file.status === "modified" &&
      onlyAddsReferences(json(fork, file.name), json(head, file.name))
    ) {
      generated.add(file.name)
    }
  }
  const moves = new Map(
    listed.filter((file) => file.status === "renamed" && file.before != null).map((file) => [file.before, file.name]),
  )
  return ownerReasons({
    baseMetrics,
    headMetrics: metricsAt(json, head) ?? {},
    changedFiles: changedFiles.filter((file) => !generated.has(file)),
    lowered: listed.flatMap((file) => [
      ...lowerings(file, reader(text, fork, head), moves).map((said) => ({ file: file.name, text: said })),
      ...goldLowerings(file.name, reader(text, fork, head)(file)).map((said) => ({ file: file.name, ...said })),
    ]),
    changedScripts: changedFiles
      .filter(packageFile)
      .filter((file) => !generated.has(file))
      .filter((file) => scriptsChanged(json(fork, file)?.scripts, json(head, file)?.scripts)),
  })
}

export const readPullMeta = (repository, number, api = github) =>
  JSON.parse(
    api([
      `repos/${repository}/pulls/${number}`,
      "--jq",
      "{head: .head.sha, headRef: .head.ref, sameRepository: (.head.repo.full_name == .base.repo.full_name), base: .base.sha, baseRef: .base.ref, files: .changed_files, body: .body, title: .title, author: {login: .user.login, type: .user.type, association: .author_association}} | @json",
    ]),
  )

export const readPullHead = (repository, number, api = github) => {
  const pulls = `repos/${repository}/pulls/${number}`
  const pull = readPullMeta(repository, number, api)
  const listed = rows(`${pulls}/files`, "{name: .filename, before: .previous_filename, status, patch}", api)
  if (listed.length !== pull.files) {
    throw new Error(`This pull request changes ${pull.files} files and only ${listed.length} can be read. Split it.`)
  }
  return { pull, listed }
}

export const pullBodyFaults = ({ api = github, repository, pull, changedFiles, body, pictures }) =>
  bodyFaults(body, {
    offBranch: githubOffBranch(githubCompare(api, repository, { head: pull.head, base: pull.base })),
    changedFiles,
    repository,
    pictures,
  })

const barRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")

const readPull = (repository, number) => {
  const { pull, listed } = readPullHead(repository, number)
  const fork = github([
    `repos/${repository}/compare/${pull.base}...${pull.head}`,
    "--jq",
    ".merge_base_commit.sha",
  ]).trim()
  const reasons = readReasons({ text: githubText(repository), fork, head: pull.head, listed })
  const changedFiles = listed.map((file) => file.name)
  const pictures = githubPictures({
    api: github,
    repository,
    number,
    branch: pull.headRef,
    sameRepository: pull.sameRepository,
    listed,
    body: pull.body,
  })
  return {
    reasons,
    pictures: pictures.links,
    changedFiles,
    title: pull.title,
    shown: beforeAfterNeed({ changedFiles, body: pull.body, repository, pictures }),
    body: pullBodyFaults({ repository, pull, changedFiles, body: pull.body, pictures }),
    wrongBase: baseFault(number, pull.baseRef),
    head: pull.head,
    terms: pullTermsFaults({ ...mainTerms(barRoot), author: pull.author, listed }),
  }
}

const githubCompare = (api, repository, sides) => (sha, side) => {
  try {
    return api([`repos/${repository}/compare/${sha}...${sides[side]}?per_page=1`, "--jq", ".status"]).trim()
  } catch (error) {
    if (missing(error) || String(error.stderr ?? error.message).includes("HTTP 422")) return undefined
    throw error
  }
}

const localGit = (root, args, env = process.env) =>
  execFileSync("git", ["-C", root, ...args], {
    encoding: "utf8",
    env,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ["ignore", "pipe", "pipe"],
  })

export const localFork = (root) => {
  try {
    localGit(root, ["rev-parse", "--verify", "--quiet", "origin/main^{commit}"])
  } catch {
    return { why: "There is no origin/main here, so this branch cannot be judged locally. CI judges it." }
  }
  try {
    return { fork: localGit(root, ["merge-base", "HEAD", "origin/main"]).trim() }
  } catch {
    return { why: "This branch has no history back to origin/main, so it cannot be judged locally. CI judges it." }
  }
}

const statusNames = { A: "added", D: "removed", M: "modified", T: "changed", R: "renamed", C: "copied" }

export const listedFiles = (nameStatus) => {
  const words = nameStatus.split("\0")
  const listed = []
  for (let at = 0; at + 1 < words.length;) {
    const letter = words[at][0]
    if (letter === "R" || letter === "C") {
      listed.push({ name: words[at + 2], before: words[at + 1], status: statusNames[letter] })
      at += 3
    } else {
      listed.push({ name: words[at + 1], status: statusNames[letter] ?? "modified" })
      at += 2
    }
  }
  return listed
}

const localText = (root) => (tree, file) => {
  try {
    return localGit(root, ["show", `${tree}:${file}`])
  } catch {
    return undefined
  }
}

export const readLocal = (root) => {
  const { fork, why } = localFork(root)
  if (why !== undefined) return { why }
  const head = workingTree(root)
  const listed = listedFiles(localGit(root, ["diff", "--name-status", "-z", "-M", fork, head]))
  return {
    reasons: readReasons({ text: localText(root), fork, head, listed }),
    shown: { shown: listed.map((file) => file.name).filter(seen), needed: true },
  }
}

const areasLine = (files) => `Areas: ${areasOf(files).join(", ") || "none"}.`

const self = fileURLToPath(import.meta.url)
const say = (line) => console.log(printable(line))
if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  const [repository, number] = process.argv.slice(2)
  try {
    const read = readPull(repository, number)
    const result = verdict(read)
    for (const line of result.lines) say(line)
    if (beforeAfterLine(read.shown) && !read.shown.needed) say(beforeAfterLine(read.shown))
    for (const link of read.pictures) say(`Before / after picture, read from the branch: ${link}`)
    if (read.pictures.length > 0)
      say(
        "Merge this pull request with a squash only. A rebase or a merge commit would put the picture in main's history.",
      )
    for (const fault of read.body) say(`Body: ${fault}`)
    if (read.body.length > 0) {
      say(`Set the fixed body with pnpm pr-body ${number} <file>. It runs these checks before it writes.`)
      process.exitCode = 1
    }
    const comments = result.lowers ? commentsFrom(github(commentsArgs(repository, number))) : []
    const signed = barSigned({
      lowers: result.lowers,
      head: read.head,
      countersign: countersignFor(comments, read.head),
    })
    if (signed.line !== undefined) say(signed.line)
    if (!signed.pass) process.exitCode = 1
    if (result.refused) {
      say(`Refused at ${read.head}: a countersign cannot pass a refusal. Fix each one above and push.`)
      process.exitCode = 1
    }
    for (const fault of read.terms) say(`Contributor terms: ${fault}`)
    if (read.terms.length > 0) process.exitCode = 1
    if (read.wrongBase !== undefined) {
      say(`Wrong base: ${read.wrongBase}`)
      process.exitCode = 1
    }
    say(areasLine(read.changedFiles))
    if (titleVerdict(read.title) !== undefined) say(`Long title: ${titleVerdict(read.title)}.`)
    const { add, remove } = labelChanges({ result, ...read })
    const issue = `repos/${repository}/issues/${number}/labels`
    for (const label of process.argv.includes("--label") ? remove : []) {
      try {
        github(["-X", "DELETE", `${issue}/${label}`])
      } catch (error) {
        if (!missing(error))
          say(`The label ${label} could not be removed: ${String(error.stderr ?? error.message).trim()}`)
      }
    }
    for (const label of process.argv.includes("--label") ? add : []) {
      try {
        github(["-X", "POST", issue, "-f", `labels[]=${label}`])
      } catch (error) {
        say(`The label ${label} could not be added: ${String(error.stderr ?? error.message).trim()}`)
      }
    }
  } catch (error) {
    console.error(printable(error.message))
    process.exit(1)
  }
}
