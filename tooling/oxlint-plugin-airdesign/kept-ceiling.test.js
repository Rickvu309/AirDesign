import assert from "node:assert/strict"
import fs from "node:fs"
import path from "node:path"
import { ceilingFaults, configFile, mainConfig } from "./kept-ceiling.js"

const root = path.resolve(import.meta.dirname, "../..")
const rule = (kept) => ({ rules: { "airdesign/deck-text-quoted": ["error", { kept }] } })

assert.deepEqual(ceilingFaults(rule({ "a.ts": 2 }), rule({ "a.ts": 3 })), [])
assert.equal(ceilingFaults(rule({ "a.ts": 4 }), rule({ "a.ts": 3 })).length, 1)
assert.equal(ceilingFaults(rule({ "b.ts": 1 }), rule({ "a.ts": 3 })).length, 1)
assert.deepEqual(ceilingFaults(rule({ "b.ts": 1 }), { rules: {} }), [])
assert.deepEqual(ceilingFaults(rule({ "b.ts": 1 }), undefined), [])

const config = JSON.parse(fs.readFileSync(path.join(root, configFile), "utf8"))
const faults = ceilingFaults(config, mainConfig(root))
assert.deepEqual(faults, [], faults.join("\n"))
