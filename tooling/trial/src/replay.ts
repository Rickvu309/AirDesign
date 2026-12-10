import { createCanvas, loadImage, type Image } from "@napi-rs/canvas"
import { execFileSync, spawn } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { compareOne, notComparedFile, reportOf, type Compared, type ReplayReport } from "./replay-compare.ts"
import { readRecorded, type Recorded } from "./replay-record.ts"
import { replayedFile, type Replayed } from "./replay-worker.ts"
import { removeTree } from "./scratch.ts"
import { SetupError } from "./task.ts"

export type Side = { readonly label: string; readonly commit?: string }

export type ReplayOptions = {
  readonly source: string
  readonly out: string
  readonly repo: string
  readonly base: Side
  readonly head: Side
  readonly jobs: number
  readonly say: (line: string) => void
  readonly lock: (job: string) => Promise<() => Promise<unknown>>
}

const git = (repo: string, args: readonly string[]): string =>
  execFileSync("git", [...args], { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trim()

export const commitOf = (repo: string, ref: string): string => {
  try {
    return git(repo, ["rev-parse", "--verify", `${ref}^{commit}`])
  } catch {
    throw new SetupError(`no commit ${ref}; fetch it first (git fetch origin)`)
  }
}

export type History = {
  readonly commitOf: (ref: string) => string
  readonly onMain: (commit: string) => boolean
  readonly parent: (commit: string) => string
  readonly forkPoint: (commit: string) => string
  readonly pullsOf: (commit: string) => readonly number[]
  readonly pull: (pr: number) => { readonly merged?: string; readonly head: string }
}

export type Asked = { readonly pr?: number; readonly base?: string; readonly head?: string }

const short = (commit: string) => commit.slice(0, 12)

const beforePull = (history: History, pr: number, from: string): string => {
  let at = from
  for (let step = 0; step < 500; step++) {
    if (!history.pullsOf(at).includes(pr)) return at
    at = history.parent(at)
  }
  throw new SetupError(`could not find where pull request ${pr} starts on main; give --base yourself`)
}

const pullsOn = (history: History, commit: string): readonly number[] =>
  history.onMain(commit) ? history.pullsOf(commit) : []

export const sidesOf = (asked: Asked, history: History, tree: string): { readonly base: Side; readonly head: Side } => {
  if (asked.pr !== undefined) {
    if (asked.base !== undefined || asked.head !== undefined)
      throw new SetupError("--pr picks both sides itself; leave out --base and --head")
    const pull = history.pull(asked.pr)
    if (pull.merged !== undefined) {
      const merged = history.commitOf(pull.merged)
      const before = beforePull(history, asked.pr, merged)
      return {
        base: { label: `before pull request ${asked.pr} ${short(before)}`, commit: before },
        head: { label: `pull request ${asked.pr} merged ${short(merged)}`, commit: merged },
      }
    }
    const head = history.commitOf(pull.head)
    const fork = history.forkPoint(head)
    return {
      base: { label: `origin/main fork point ${short(fork)}`, commit: fork },
      head: { label: `pull request ${asked.pr} head ${short(head)}`, commit: head },
    }
  }
  const sideOf = (ref: string): Side => {
    const commit = history.commitOf(ref)
    return { label: commit.startsWith(ref) ? short(commit) : `${ref} ${short(commit)}`, commit }
  }
  const head: Side = asked.head === undefined ? { label: `this work tree on ${short(tree)}` } : sideOf(asked.head)
  const headCommit = head.commit ?? tree
  const headPulls = asked.head === undefined ? [] : pullsOn(history, headCommit)
  if (asked.base === undefined) {
    if (headPulls.length === 1) {
      const before = beforePull(history, headPulls[0]!, headCommit)
      return { base: { label: `before pull request ${headPulls[0]} ${short(before)}`, commit: before }, head }
    }
    const fork = history.forkPoint(headCommit)
    return { base: { label: `origin/main fork point ${short(fork)}`, commit: fork }, head }
  }
  const base = sideOf(asked.base)
  const shared = pullsOn(history, base.commit!).find((pr) => pullsOn(history, headCommit).includes(pr))
  if (shared !== undefined)
    throw new SetupError(
      `--base ${asked.base} is inside pull request ${shared}, the same one as the head, so the replay would miss what came before it; its base is ${short(beforePull(history, shared, headCommit))}: run with --pr ${shared}`,
    )
  return { base, head }
}

export const gitHistory = (repo: string): History => ({
  commitOf: (ref) => commitOf(repo, ref),
  onMain: (commit) => {
    try {
      git(repo, ["merge-base", "--is-ancestor", commit, "origin/main"])
      return true
    } catch {
      return false
    }
  },
  parent: (commit) => git(repo, ["rev-parse", `${commit}^1`]),
  forkPoint: (commit) => git(repo, ["merge-base", "origin/main", commit]),
  pullsOf: (commit) =>
    JSON.parse(
      execFileSync(
        "gh",
        ["api", `repos/{owner}/{repo}/commits/${commit}/pulls`, "--jq", "[.[] | select(.merged_at != null) | .number]"],
        { cwd: repo, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
      ),
    ) as number[],
  pull: (pr) => {
    const read = JSON.parse(
      execFileSync("gh", ["pr", "view", String(pr), "--json", "mergeCommit,headRefOid"], {
        cwd: repo,
        encoding: "utf8",
        stdio: ["ignore", "pipe", "pipe"],
      }),
    ) as { mergeCommit?: { oid?: string } | null; headRefOid: string }
    const merged = read.mergeCommit?.oid
    return merged === undefined ? { head: read.headRefOid } : { merged, head: read.headRefOid }
  },
})

const workerFile = path.join(import.meta.dirname, "replay-worker.ts")

const checkout = async (options: ReplayOptions, commit: string): Promise<string> => {
  const folder = path.join(options.out, "checkouts", commit.slice(0, 12))
  if (!existsSync(path.join(folder, "node_modules"))) {
    try {
      git(options.repo, ["worktree", "remove", "--force", folder])
    } catch {}
    removeTree(folder)
    mkdirSync(path.dirname(folder), { recursive: true })
    git(options.repo, ["worktree", "add", "--detach", "--quiet", folder, commit])
    const release = await options.lock("trial replay checkout")
    try {
      execFileSync("pnpm", ["install", "--frozen-lockfile", "--prefer-offline", "--silent"], {
        cwd: folder,
        stdio: ["ignore", "ignore", "inherit"],
      })
    } finally {
      await release()
    }
    options.say(`checked out ${commit.slice(0, 12)} into ${folder}`)
  }
  return folder
}

const runWorker = (root: string, recorded: string, out: string): Promise<void> =>
  new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [
        "--import",
        path.join(root, "apps", "api", "src", "source-hooks.ts"),
        workerFile,
        "--root",
        root,
        "--recorded",
        recorded,
        "--out",
        out,
      ],
      { cwd: root, stdio: ["ignore", "ignore", "pipe"] },
    )
    let said = ""
    child.stderr.on("data", (chunk: Buffer) => {
      said = `${said}${chunk.toString()}`.slice(-4000)
    })
    child.on("error", reject)
    child.on("close", (code) =>
      code === 0 ? resolve() : reject(new Error(`the replay worker in ${root} exited ${String(code)}: ${said.trim()}`)),
    )
  })

const replaySide = async (
  options: ReplayOptions,
  root: string,
  name: "base" | "head",
  recorded: readonly Recorded[],
): Promise<Replayed[]> => {
  const folder = path.join(options.out, name)
  removeTree(folder)
  mkdirSync(folder, { recursive: true })
  const jobs = Math.max(1, Math.min(options.jobs, recorded.length))
  const chunks = Array.from({ length: jobs }, (_, job) => recorded.filter((_each, at) => at % jobs === job))
  await Promise.all(
    chunks.map((chunk, job) => {
      const file = path.join(folder, `recorded-${job}.json`)
      writeFileSync(file, JSON.stringify(chunk))
      return runWorker(root, file, path.join(folder, String(job)))
    }),
  )
  const read = chunks.map((_chunk, job) =>
    readFileSync(path.join(folder, String(job), replayedFile), "utf8")
      .split("\n")
      .filter((line) => line !== "")
      .map((line) => JSON.parse(line) as Replayed),
  )
  return recorded.map((each, at) => {
    const found = read[at % jobs]![Math.floor(at / jobs)]
    return found?.name === each.name ? found : { name: each.name, calls: [], error: "the worker wrote no answer" }
  })
}

const differs = 24

export const pixelsApart = async (base: string | undefined, head: string | undefined): Promise<number> => {
  if (base === undefined || head === undefined) return base === head ? 0 : 1
  const was = readFileSync(base)
  const now = readFileSync(head)
  if (was.equals(now)) return 0
  if (base.endsWith(".txt") || head.endsWith(".txt")) return 1
  return Math.max(1, await pixelsOver(was, now))
}

const pixelsOver = async (was: Buffer, now: Buffer): Promise<number> => {
  const [a, b] = await Promise.all([loadImage(was), loadImage(now)])
  if (a.width !== b.width || a.height !== b.height) return Math.max(a.width * a.height, b.width * b.height)
  const pixels = (image: Image) => {
    const canvas = createCanvas(image.width, image.height)
    const context = canvas.getContext("2d")
    context.drawImage(image, 0, 0)
    return context.getImageData(0, 0, image.width, image.height).data
  }
  const [left, right] = [pixels(a), pixels(b)]
  let count = 0
  for (let at = 0; at < left.length; at += 4)
    if (
      Math.abs(left[at]! - right[at]!) > differs ||
      Math.abs(left[at + 1]! - right[at + 1]!) > differs ||
      Math.abs(left[at + 2]! - right[at + 2]!) > differs
    )
      count++
  return count
}

const sheetWidth = 640

const sheetOf = async (compared: Compared, file: string): Promise<void> => {
  const gap = 16
  const height = Math.round((sheetWidth * 9) / 16)
  const canvas = createCanvas(gap * 3 + sheetWidth * 2, gap + compared.slides.length * (height + gap))
  const context = canvas.getContext("2d")
  context.fillStyle = "rgb(230 230 230)"
  context.fillRect(0, 0, canvas.width, canvas.height)
  for (const [row, slide] of compared.slides.entries())
    for (const [column, picture] of [slide.base, slide.head].entries()) {
      if (picture === undefined || picture.endsWith(".txt")) continue
      const image = await loadImage(readFileSync(picture))
      const scale = Math.min(sheetWidth / image.width, height / image.height)
      context.drawImage(
        image,
        gap + column * (sheetWidth + gap),
        gap + row * (height + gap),
        Math.round(image.width * scale),
        Math.round(image.height * scale),
      )
    }
  writeFileSync(file, canvas.toBuffer("image/png"))
}

export const replayCompare = async (
  recorded: readonly Recorded[],
  base: readonly Replayed[],
  head: readonly Replayed[],
  out: string,
  sides: { readonly base: string; readonly head: string },
): Promise<ReplayReport> => {
  const compared: Compared[] = []
  for (const [at, each] of recorded.entries()) {
    const pairs = new Map<string, number>()
    const slides = Math.max(base[at]?.pictures?.length ?? 0, head[at]?.pictures?.length ?? 0)
    for (let slide = 0; slide < slides; slide++) {
      const was = base[at]?.pictures?.[slide]
      const now = head[at]?.pictures?.[slide]
      pairs.set(`${was}|${now}`, await pixelsApart(was, now))
    }
    compared.push(compareOne(each, base[at]!, head[at]!, (was, now) => pairs.get(`${was}|${now}`) ?? 0))
  }
  const sheets = new Map<string, string>()
  const folder = path.join(out, "sheets")
  removeTree(folder)
  for (const [at, each] of compared.entries())
    if (each.slides.length > 0) {
      mkdirSync(folder, { recursive: true })
      const file = path.join(folder, `${String(at + 1).padStart(4, "0")}.png`)
      await sheetOf(each, file)
      sheets.set(each.name, file)
    }
  return reportOf(compared, sides, sheets)
}

export const runReplay = async (options: ReplayOptions): Promise<ReplayReport> => {
  const recorded = readRecorded(options.source)
  if (recorded.length === 0) throw new SetupError(`no transcript under ${options.source} holds an AirDesign call`)
  mkdirSync(options.out, { recursive: true })
  const made: string[] = []
  const rootOf = async (side: Side) => {
    if (side.commit === undefined) return options.repo
    const folder = await checkout(options, side.commit)
    made.push(folder)
    return folder
  }
  try {
    const baseRoot = await rootOf(options.base)
    const headRoot = await rootOf(options.head)
    const release = await options.lock("trial replay")
    let base: Replayed[]
    let head: Replayed[]
    try {
      options.say(`replaying ${recorded.length} transcripts on base ${options.base.label}`)
      base = await replaySide(options, baseRoot, "base", recorded)
      options.say(`replaying ${recorded.length} transcripts on head ${options.head.label}`)
      head = await replaySide(options, headRoot, "head", recorded)
    } finally {
      await release()
    }
    const report = await replayCompare(recorded, base, head, options.out, {
      base: options.base.label,
      head: options.head.label,
    })
    writeFileSync(path.join(options.out, "report.txt"), report.text)
    writeFileSync(path.join(options.out, "answers.diff"), report.diff)
    writeFileSync(path.join(options.out, notComparedFile), report.notCompared)
    return report
  } finally {
    for (const folder of made) {
      try {
        git(options.repo, ["worktree", "remove", "--force", folder])
      } catch {
        removeTree(folder)
      }
    }
  }
}
