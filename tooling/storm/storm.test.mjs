import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { test } from "node:test"
import { failureLine, fixedSeeds, main, parseArguments, readReplay, ruleOf, traceLine, UsageError } from "./storm.mjs"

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
  assert.equal(parseArguments(["--mix", "plain", "--seed", "3"]).mix, "plain")
  assert.equal(parseArguments(["--fault", "stale-width", "--trace"]).fault, "stale-width")
  for (const wrong of [
    ["--seeds"],
    ["--seeds", "many"],
    ["--seeds", "0"],
    ["--minutes", "0"],
    ["--minutes", "-1"],
    ["--seed", "1", "--replay", "x.json"],
    ["--seed", "1", "--minutes", "2"],
    ["--from", "3", "--seed", "4"],
    ["--from", "3"],
    ["--trace"],
    ["--replay"],
    ["--fault"],
    ["--mix", "both"],
    ["--mix", "plain", "--fault", "x"],
    ["--fault", "x", "--seed", "2"],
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
    mix: "blocks",
    seed: 42,
    step: 200,
    detail: "undo of a1-1 left w:4/fills",
    shrunk: { draws: 15, steps: 7, actors: ["a"] },
    file: "f.json",
  })
  assert.match(line, /fault already on main: pnpm storm --seed 42 in a checkout of origin\/main/)
  assert.match(
    failureLine({ rule: "edits-kept", mix: "plain", seed: 3, step: 9, detail: "", sameAs: 2 }),
    /pnpm storm --mix plain --seed 3/,
  )
})

test("names a fault by rule, kind and field, and each way a saved trace can change", () => {
  assert.equal(ruleOf({ rule: "undo-restores" }), "undo-restores")
  assert.equal(
    ruleOf({ rule: "write-kept", kind: "call-then-redraw", field: "opacity" }),
    "write-kept/call-then-redraw on opacity",
  )
  const fixed = traceLine({ id: "stale-width", as: "fixed" })
  assert.match(
    fixed,
    /^fixed stale-width: .*looks fixed\..* move the entry from "tracked" to "fixed" with the same trace/,
  )
  assert.doesNotMatch(fixed, /delete/)
  assert.match(fixed, /storm --fault stale-width --trace.*origin\/main.*shrink a new trace/)
  const failing = traceLine({ id: "stale-width", as: "fixed" }, { failing: true })
  assert.match(failing, /^stopped stale-width: .*also broke a rule.*Fix those first/)
  assert.doesNotMatch(failing, /Move the entry/)
  const other = traceLine({
    id: "stale-width",
    as: "other",
    wanted: "binding-kept/stale on box.w at step 30",
    finding: { rule: "copy-keeps-source", step: 30, detail: "b3-1: g:2 missing" },
  })
  assert.match(
    other,
    /now breaks copy-keeps-source at step 30 instead of binding-kept\/stale on box\.w at step 30.*compare pnpm storm --fault stale-width with origin\/main before you touch the entry/,
  )
  assert.match(
    traceLine({
      id: "look-then-data",
      as: "again",
      finding: { rule: "write-kept", kind: "look-then-data", step: 22, detail: "" },
    }),
    /^back look-then-data: a trace whose fault was fixed fails again/,
  )
})

test("keeps a fixed list of clean seeds for ci and the gate, and hunts from a random seed it prints", async () => {
  for (const mix of ["blocks", "plain", "values", "together"]) {
    assert.ok(fixedSeeds[mix].length > 0, mix)
    assert.equal(new Set(fixedSeeds[mix]).size, fixedSeeds[mix].length, mix)
  }
  const hunt = await captured(["--seeds", "1", "--mix", "plain", "--json"])
  const printed = JSON.parse(hunt.text)
  assert.equal(hunt.status, 0, hunt.text)
  assert.ok(Number.isSafeInteger(printed.from))
  let text = ""
  await main(["--seeds", "1", "--mix", "plain", "--out", out], { write: (chunk) => (text += chunk), draw: () => 77 })
  assert.match(text, /seeds from 77 \(hunt; pnpm storm --from 77 runs the same seeds\)/)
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
  assert.equal(result.seeds, 32)
  assert.deepEqual(Object.keys(result.runs), ["blocks", "plain", "values", "together"])
  assert.deepEqual(result.traces.broken, [])
  assert.ok(result.traces.replayed > 0)
  assert.equal(result.from, 1)
  assert.deepEqual(result.failures, [])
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

test("the gate runs the fixed storm set when the edit path or the blocks it draws change, and ci runs all of it with the source part", async () => {
  const { checkSteps } = await import("../check/check-steps.mjs")
  const chosen = (packages) =>
    checkSteps
      .affectedGateStages({ tests: [], tooling: [], packages })
      .flat()
      .map(([name]) => name)
  assert.ok(chosen(["packages/live"]).includes("storm"))
  assert.ok(chosen(["packages/doom"]).includes("storm"))
  assert.ok(chosen(["packages/taste"]).includes("storm"))
  assert.ok(!chosen(["packages/agent", "apps/web"]).includes("storm"))
  const gated = checkSteps
    .affectedGateStages({ tests: [], tooling: [], packages: ["packages/taste"] })
    .flat()
    .find(([name]) => name === "storm")
  assert.deepEqual(gated[2], ["tooling/storm/storm.mjs"])
  const source = checkSteps
    .stagesFor("source", true)
    .flat()
    .flatMap((entry) => (typeof entry[0] === "string" ? [entry] : entry))
  assert.ok(source.some(([name, , args]) => name === "storm" && args.join(" ") === "tooling/storm/storm.mjs"))
})
