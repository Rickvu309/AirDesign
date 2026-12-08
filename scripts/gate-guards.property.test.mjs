import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import fc from "fast-check"
import { pushedRefs } from "./checked.mjs"
import { checkSteps } from "../tooling/check/check-steps.mjs"
import { runGate } from "./gate.mjs"
import { propertyParameters } from "./property-seed.mjs"
import { usedByAProcess } from "../tooling/worktrees/worktrees.mjs"

const parameters = (test, index, numRuns) =>
  propertyParameters({ env: process.env, parameters: { numRuns }, file: fileURLToPath(import.meta.url), test, index })

const cheapNames = checkSteps
  .cheapGateStages()
  .flat()
  .map(([name]) => name)
const laterNames = ["unit-tests", "script-tests", "site-build", "browser-build", "browser-tests"]
for (const name of laterNames)
  if (checkSteps.kindOf(name) === undefined) throw new Error(`${name} is no check step; update this test`)

const outcome = fc.record({ status: fc.constantFrom(0, 0, 0, 1, "hung"), wait: fc.nat({ max: 3 }) })
const gateRun = fc.record({
  cheap: fc.uniqueArray(fc.constantFrom(...cheapNames), { minLength: 1, maxLength: 5 }),
  later: fc.array(fc.uniqueArray(fc.constantFrom(...laterNames), { minLength: 1, maxLength: 3 }), {
    minLength: 1,
    maxLength: 2,
  }),
  outcomes: fc.dictionary(fc.constantFrom(...cheapNames, ...laterNames), outcome),
})

await fc.assert(
  fc.asyncProperty(gateRun, async ({ cheap, later, outcomes }) => {
    const running = new Set()
    const finished = new Map()
    let stamps = 0
    let runningAtStamp = 0
    await runGate({
      cheap: [cheap.map((name) => [name])],
      later: async () => later.map((stage) => stage.map((name) => [name])),
      run: async ([name]) => {
        const { status, wait } = outcomes[name] ?? { status: 0, wait: 0 }
        running.add(name)
        await new Promise((resolve) => setTimeout(resolve, wait))
        running.delete(name)
        finished.set(name, status)
        return status
      },
      stamp: () => {
        stamps += 1
        runningAtStamp = running.size
      },
    })
    await new Promise((resolve) => setTimeout(resolve, 5))
    const every = [...new Set([...cheap, ...later.flat()])]
    const failed = [...finished].filter(([, status]) => status !== 0).map(([name]) => name)
    if (stamps > 1) throw new Error(`stamped ${stamps} times`)
    if (stamps === 1) {
      if (runningAtStamp > 0) throw new Error(`stamped while ${runningAtStamp} steps still ran`)
      const missed = every.filter((name) => !finished.has(name))
      if (missed.length > 0) throw new Error(`stamped though ${missed.join(", ")} never finished`)
      const unforgiven = failed.filter((name) => !checkSteps.stampable([name], true))
      if (unforgiven.length > 0) throw new Error(`stamped though ${unforgiven.join(", ")} failed`)
    }
    if (stamps === 0 && failed.length === 0) throw new Error("every step passed and nothing was stamped")
  }),
  parameters("stamps only once every step finished and passed or may fail and still stamp", 0, 150),
)

const sha = fc.stringMatching(/^[0-9a-f]{40}$/)
const zero = "0".repeat(40)
const pushLine = fc.record({
  ref: fc.constantFrom("refs/heads/main", "refs/heads/x", "(delete)", "HEAD"),
  local: fc.oneof(sha, fc.constant(zero)),
  to: fc.constantFrom("refs/heads/main", "refs/heads/x"),
  remote: fc.oneof(sha, fc.constant(zero)),
  space: fc.constantFrom(" ", "  ", "\t"),
})

fc.assert(
  fc.property(fc.array(pushLine, { maxLength: 6 }), fc.constantFrom("\n", "\n\n"), (lines, gap) => {
    const text = lines.map(({ ref, local, to, remote, space }) => [ref, local, to, remote].join(space)).join(gap)
    const read = pushedRefs(text).map(({ commit }) => commit)
    const pushed = lines.filter(({ local }) => local !== zero).map(({ local }) => local)
    if (JSON.stringify(read) !== JSON.stringify(pushed))
      throw new Error(`read ${JSON.stringify(read)} from a push of ${JSON.stringify(pushed)}`)
  }),
  parameters("reads every pushed commit that is not a deletion", 1, 300),
)

const worktree = "/w/AirDesign/fix-a"
const place = fc.constantFrom(worktree, `${worktree}/scripts`, "/w/AirDesign/fix-ab", "/w/AirDesign", "/tmp/other")
const holds = (where) => where === worktree || where.startsWith(`${worktree}/`)
const entry = fc.record({
  cwd: fc.option(place, { nil: undefined }),
  fds: fc.array(place, { maxLength: 2 }),
  cmdline: fc.array(place, { maxLength: 2 }),
  unreadable: fc.boolean(),
})

fc.assert(
  fc.property(fc.array(entry, { maxLength: 5 }), (entries) => {
    const proc = fs.mkdtempSync(path.join(os.tmpdir(), "fake-proc-"))
    try {
      entries.forEach(({ cwd, fds, cmdline, unreadable }, at) => {
        const dir = path.join(proc, String(100 + at))
        fs.mkdirSync(path.join(dir, "fd"), { recursive: true })
        if (unreadable) return
        if (cwd !== undefined) fs.symlinkSync(cwd, path.join(dir, "cwd"))
        fds.forEach((target, fd) => fs.symlinkSync(target, path.join(dir, "fd", String(fd))))
        fs.writeFileSync(path.join(dir, "cmdline"), cmdline.map((word) => `${word}\0`).join(""))
      })
      fs.mkdirSync(path.join(proc, "self"))
      const used = entries.some(
        ({ cwd, fds, cmdline, unreadable }) =>
          !unreadable && [...(cwd === undefined ? [] : [cwd]), ...fds, ...cmdline].some(holds),
      )
      if (usedByAProcess(worktree, proc) !== used)
        throw new Error(`said ${String(!used)} for a worktree ${used ? "a process uses" : "no process uses"}`)
    } finally {
      fs.rmSync(proc, { recursive: true, force: true })
    }
  }),
  parameters("keeps a worktree whenever a readable process names it, whatever other entries fail to read", 2, 150),
)
