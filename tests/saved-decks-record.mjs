import { execFileSync } from "node:child_process"
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { homedir } from "node:os"
import path from "node:path"
import { gzipSync } from "node:zlib"

const repo = path.resolve(import.meta.dirname, "..")
const corpus = path.join(repo, "packages/taste/src/saved-decks/fixtures")
const recorderTest = path.join("packages", "taste", "src", "testing", "record-saved-deck.test.ts")
const slidesPerDeck = 40
const layersPerDeck = 4000

const recorderSource = `import { writeFileSync } from "node:fs"
import * as doom from "@airdesign/doom"
import { it } from "vitest"

import { block, blocks, formats, newDeckTheme } from "../index.js"
import { sampleOf } from "./samples.js"

const plain = (map) => Object.fromEntries([...map].map(([key, value]) => [key, value instanceof Map ? plain(value) : value]))
const layersIn = (node) => 1 + (node.children ?? []).reduce((sum, child) => sum + layersIn(child), 0)
const stored = (fold) => ({
  rev: fold.rev,
  nodes: plain(fold.nodes),
  revs: plain(fold.revs),
  onces: plain(fold.onces),
  runs: Object.fromEntries([...fold.runs].map(([name, run]) => [name, { ...run, guarded: [...run.guarded] }])),
})

it("records the decks this commit saves", () => {
  const theme = newDeckTheme
  const decks = []
  const refused = []
  for (const format of formats) {
    const slides = blocks().flatMap(({ name }) => {
      try {
        return [{ name, children: [block(name, sampleOf(name), { theme, size: format.size })] }]
      } catch (error) {
        refused.push({ format: format.name, block: name, why: String(error?.message ?? error).slice(0, 160) })
        return []
      }
    })
    let held = []
    let layers = 0
    const close = () => {
      if (held.length === 0) return
      decks.push({ format: format.name, fold: stored(doom.doomFromTree({ theme, size: format.size, slides: held }).doom) })
      held = []
      layers = 0
    }
    for (const slide of slides) {
      const more = 1 + layersIn(slide.children[0])
      if (held.length >= ${slidesPerDeck} || layers + more > ${layersPerDeck}) close()
      held.push(slide)
      layers += more
    }
    close()
  }
  writeFileSync(process.env.SAVED_DECK_OUT, JSON.stringify({ refused, decks }))
}, 600_000)
`

const git = (...args) => execFileSync("git", args, { cwd: repo, encoding: "utf8" }).trim()

function record(commit) {
  const sha = git("rev-parse", "--verify", `${commit}^{commit}`)
  const short = sha.slice(0, 10)
  const committed = git("show", "-s", "--format=%cI", sha)
  const day = committed.slice(0, 10)
  const scratch = path.join(homedir(), "tmp", `saved-deck-${short}`)
  const out = path.join(scratch, "saved-deck.json")
  if (existsSync(scratch)) git("worktree", "remove", "--force", scratch)
  git("worktree", "add", "--detach", scratch, sha)
  try {
    const run = (command, args) =>
      execFileSync(command, args, { cwd: scratch, stdio: "inherit", env: { ...process.env, SAVED_DECK_OUT: out } })
    run("pnpm", ["install", "--frozen-lockfile", "--prefer-offline"])
    writeFileSync(path.join(scratch, recorderTest), recorderSource)
    run("pnpm", ["exec", "vitest", "run", recorderTest])
    const { refused, decks } = JSON.parse(readFileSync(out, "utf8"))
    mkdirSync(corpus, { recursive: true })
    const name = `${day}-${short}.json.gz`
    writeFileSync(
      path.join(corpus, name),
      gzipSync(JSON.stringify({ commit: sha, committed, refused, decks }), { level: 9 }),
    )
    const placed = decks.reduce(
      (sum, { fold }) => sum + Object.values(fold.nodes).filter((node) => node.origin).length,
      0,
    )
    console.log(
      `${name}: ${String(decks.length)} decks, ${String(placed)} blocks placed, ${String(refused.length)} refused`,
    )
  } finally {
    git("worktree", "remove", "--force", scratch)
  }
}

const commits = process.argv.slice(2)
if (commits.length === 0) {
  console.error("Usage: node tests/saved-decks-record.mjs <commit>...")
  process.exit(1)
}
for (const commit of commits) record(commit)
