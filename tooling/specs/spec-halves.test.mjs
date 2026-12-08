import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { halfFaults, readHalves } from "./spec-halves.mjs"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..")

assert.deepEqual(halfFaults(root), [])

const scratch = fs.mkdtempSync(path.join(os.tmpdir(), "airdesign-spec-halves-"))
process.on("exit", () => fs.rmSync(scratch, { recursive: true, force: true }))
for (const spec of ["doom-runs", "doom-runs-notes"])
  fs.cpSync(path.join(root, "specs", spec), path.join(scratch, "specs", spec), { recursive: true })
const halves = { "doom-runs-notes": readHalves(root)["doom-runs-notes"] }
const notes = path.join(scratch, "specs/doom-runs-notes/DoomRunsNotes.tla")
const runs = path.join(scratch, "specs/doom-runs/DoomRuns.tla")
const original = { notes: fs.readFileSync(notes, "utf8"), runs: fs.readFileSync(runs, "utf8") }
const guard = "  /\\ Protect(TRUE, FALSE)\n"
assert.ok(original.notes.includes(guard))

assert.deepEqual(halfFaults(scratch, halves), [])
assert.deepEqual(halfFaults(scratch, halves, ["undo-frames"]), [])

fs.writeFileSync(
  notes,
  `${original.notes.replace("Run a writes the notes here", "Run a writes its notes here")}\n\\* note\n`,
)
assert.deepEqual(halfFaults(scratch, halves), [])

fs.writeFileSync(notes, original.notes.replace(guard, "  /\\ Protect(TRUE, TRUE)\n"))
const [ruleChanged, ...ruleRest] = halfFaults(scratch, halves, ["doom-runs"])
assert.equal(ruleRest.length, 0)
assert.match(
  ruleChanged,
  /^specs\/doom-runs-notes is a half of specs\/doom-runs and differs beyond its partition: "\/\\ Protect\(TRUE, TRUE\)"/,
)

fs.writeFileSync(runs, original.runs.replace(guard, "  /\\ Protect(TRUE, TRUE)\n"))
assert.deepEqual(halfFaults(scratch, halves), [])

fs.writeFileSync(notes, original.notes)
fs.writeFileSync(
  runs,
  original.runs.replace('\\/ WriteA("T") \\/ WriteB', '\\/ WriteA("T") \\/ WriteA("N") \\/ WriteB'),
)
assert.match(halfFaults(scratch, halves).join("\n"), /the partition .* appears 0 times, not once/)

fs.writeFileSync(runs, `${original.runs.trimEnd()}\nExtra == TRUE\n`)
assert.match(
  halfFaults(scratch, halves)[0],
  /differs beyond its partition: "" where specs\/doom-runs has "Extra == TRUE"/,
)
fs.writeFileSync(runs, original.runs)

const config = path.join(scratch, "specs/doom-runs-notes/DoomRunsNotes.cfg")
fs.appendFileSync(config, "PROPERTY Extra\n")
assert.deepEqual(halfFaults(scratch, halves), [
  "specs/doom-runs-notes/DoomRunsNotes.cfg differs from specs/doom-runs/DoomRuns.cfg. Both halves check the same rules.",
])
fs.copyFileSync(path.join(scratch, "specs/doom-runs/DoomRuns.cfg"), config)

const covers = path.join(scratch, "specs/doom-runs-notes/covers.json")
const listed = JSON.parse(fs.readFileSync(covers, "utf8"))
fs.writeFileSync(covers, JSON.stringify({ ...listed, covers: listed.covers.slice(1) }))
assert.deepEqual(halfFaults(scratch, halves), [
  "specs/doom-runs-notes/covers.json names other code than specs/doom-runs/covers.json. Both halves cover the same code.",
])

fs.rmSync(path.join(scratch, "specs/doom-runs-notes"), { recursive: true })
assert.deepEqual(halfFaults(scratch, halves), ["tooling/specs/spec-halves.json: specs/doom-runs-notes has no model"])
