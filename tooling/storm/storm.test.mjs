import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { commitVariable } from "../../scripts/property-seed.mjs"
import { commitOf, failureLine, firstSeed, main, parseArguments, readReplay, UsageError } from "./storm.mjs"

const entry = path.join(import.meta.dirname, "storm.mjs")
const out = fs.mkdtempSync(path.join(os.homedir(), ".cache", "storm-test-"))
process.on("exit", () => fs.rmSync(out, { recursive: true, force: true }))

const storm = (...args) => {
  const ran = spawnSync(process.execPath, [entry, ...args, "--out", out], { encoding: "utf8" })
  return { status: ran.status, stdout: ran.stdout, stderr: ran.stderr }
}

const captured = async (argv) => {
  let text = ""
  const status = await main(argv, { write: (chunk) => (text += chunk) })
  return { status, text }
}

test("reads each option and refuses what cannot be run", () => {
  assert.deepEqual(parseArguments(["--seeds", "40", "--json"]), {
    json: true,
    trace: false,
    out: parseArguments([]).out,
    seeds: 40,
  })
  assert.equal(parseArguments(["--seed", "12", "--trace"]).seed, 12)
  assert.equal(parseArguments(["--minutes", "10", "--seeds", "5"]).minutes, 10)
  assert.equal(parseArguments(["--minutes", "0.5"]).minutes, 0.5)
  for (const wrong of [
    ["--seeds"],
    ["--seeds", "many"],
    ["--seeds", "0"],
    ["--minutes", "0"],
    ["--minutes", "-1"],
    ["--seed", "1", "--replay", "x.json"],
    ["--seed", "1", "--minutes", "2"],
    ["--from", "3", "--seed", "4"],
    ["--trace"],
    ["--replay"],
    ["--loud"],
  ])
    assert.throws(() => parseArguments(wrong), UsageError, wrong.join(" "))
})

test("answers a usage mistake with one line and exit 2, as text or JSON", async () => {
  assert.deepEqual(await captured(["--loud"]), {
    status: 2,
    text: "storm: --loud is not a storm option. Run pnpm storm --help.\n",
  })
  assert.deepEqual(await captured(["--loud", "--json"]), {
    status: 2,
    text: `${JSON.stringify({ error: "--loud is not a storm option" })}\n`,
  })
  const help = await captured(["--help"])
  assert.equal(help.status, 0)
  assert.match(help.text, /pnpm storm --replay <file>/)
})

test("a failure line names the check for a fault already on main", () => {
  const line = failureLine({
    rule: "undo-restores",
    seed: 42,
    step: 200,
    detail: "undo of a1-1 left w:4/fills",
    shrunk: { draws: 15, steps: 7, actors: ["a"] },
    file: "f.json",
  })
  assert.match(line, /fault already on main: pnpm storm --seed 42 in a checkout of origin\/main/)
})

test("picks its first seed from the commit, the way property tests do", () => {
  assert.equal(commitOf({ [commitVariable]: "abc" }), "abc")
  assert.equal(
    commitOf({}, () => {
      throw new Error("no git")
    }),
    "",
  )
  assert.equal(firstSeed(""), 1)
  assert.equal(firstSeed("abc"), firstSeed("abc"))
  assert.notEqual(firstSeed("abc"), firstSeed("abd"))
  assert.ok(firstSeed("abc") >= 0)
})

test("reads a saved replay or a bare list of draws, and refuses anything else", () => {
  const saved = path.join(out, "saved.json")
  fs.writeFileSync(saved, JSON.stringify({ draws: [1, 2], steps: 9, actors: ["a"] }))
  assert.deepEqual(readReplay(saved), { draws: [1, 2], steps: 9, actors: ["a"] })
  fs.writeFileSync(saved, "[3, 0, 4]")
  assert.deepEqual(readReplay(saved), { draws: [3, 0, 4] })
  fs.writeFileSync(saved, '{"draws": [-1]}')
  assert.throws(() => readReplay(saved), UsageError)
  assert.throws(() => readReplay(path.join(out, "missing.json")), UsageError)
})

test("runs seeds on the real edit path and gives the same trace for one seed twice", () => {
  const run = storm("--seeds", "8", "--from", "1", "--json")
  assert.equal(run.status, 0, run.stdout + run.stderr)
  const result = JSON.parse(run.stdout)
  assert.equal(result.seeds, 8)
  assert.equal(result.from, 1)
  assert.deepEqual(result.failures, [])
  assert.equal(result.picked, false)
  assert.doesNotMatch(storm("--seeds", "1", "--from", "1").stdout, /picked by commit/)
  const once = JSON.parse(storm("--seed", "5", "--json").stdout)
  const again = JSON.parse(storm("--seed", "5", "--json").stdout)
  assert.match(once.hash, /^[0-9a-f]{12}$/)
  assert.equal(again.hash, once.hash)
  assert.equal(run.stderr, "")
})

test("replays the saved draws of a seed to the same trace", () => {
  const seeded = JSON.parse(storm("--seed", "3", "--json").stdout)
  assert.ok(fs.existsSync(seeded.file), seeded.file)
  const replayed = JSON.parse(storm("--replay", seeded.file, "--json").stdout)
  assert.equal(replayed.hash, seeded.hash)
  assert.equal(replayed.draws, seeded.draws)
})

test("the gate runs storm when the edit path changes, and ci runs it with the source part", async () => {
  const { checkSteps } = await import("../../scripts/check-steps.mjs")
  const chosen = (packages) =>
    checkSteps
      .affectedGateStages({ tests: [], tooling: [], packages })
      .flat()
      .map(([name]) => name)
  assert.ok(chosen(["packages/live"]).includes("storm"))
  assert.ok(chosen(["packages/doom"]).includes("storm"))
  assert.ok(!chosen(["packages/taste", "apps/web"]).includes("storm"))
  const source = checkSteps
    .stagesFor("source", true)
    .flat()
    .flatMap((entry) => (typeof entry[0] === "string" ? [entry] : entry))
  assert.ok(source.some(([name, , args]) => name === "storm" && args.join(" ") === "tooling/storm/storm.mjs"))
})
