import { availableParallelism } from "node:os"

import { beforeAll, describe, expect, it, vi } from "vitest"

import { resultChars, scriptLimits } from "./budget.js"
import { handBack, watching } from "./hand-back.js"
import { scriptPool, type Operation, type ScriptEnd } from "./script-pool.js"
import { stopped } from "./script-stop.js"

const echo: Operation = async (verb, fields) =>
  verb === "refuse" ? { ok: false, message: "Operation 1 (refuse): no." } : { ok: true, value: { verb, fields } }
const scripts = scriptPool(["insert", "refuse"])
const runScript = (script: string, account = "account-a", ms: number = scriptLimits.ms) =>
  scripts.run({ account, script, operation: echo, ms })

describe("script pool", () => {
  beforeAll(async () => {
    const ready = await Promise.all([runScript("0", "account-a"), runScript("0", "account-b")])
    if (ready.some((end) => !end.ok)) throw new Error(JSON.stringify(ready))
  })

  it("leaves a hidden function out of the script exactly as if it were never defined", async () => {
    const script =
      "[typeof refuse, Object.keys(globalThis).includes('refuse'), (() => { try { refuse({}) } catch (e) { return `${e.name}: ${e.message}` } })()]"
    const hidden = await scripts.run({ account: "account-a", script, hidden: ["refuse"], operation: echo })
    const never = await scriptPool(["insert"]).run({ account: "account-a", script, operation: echo })
    expect(hidden).toEqual(never)
    expect(hidden).toMatchObject({ ok: true, result: ["undefined", false, expect.stringMatching(/^ReferenceError/)] })
    const thrown = "insert({})\nrefuse({})"
    expect(await scripts.run({ account: "account-a", script: thrown, hidden: ["refuse"], operation: echo })).toEqual(
      await scriptPool(["insert"]).run({ account: "account-a", script: thrown, operation: echo }),
    )
  })

  it("answers another account in under a second while one account submits four looping scripts", async () => {
    const loops = [1_500, 250, 250, 250].map((ms) => runScript("while (true) {}", "account-a", ms))
    const started = performance.now()
    const other = await runScript("1 + 1", "account-b")
    const answeredAfter = performance.now() - started
    const ended = await Promise.all(loops)

    expect(other).toMatchObject({ ok: true, result: 2 })
    expect(answeredAfter).toBeLessThan(1_000)
    expect(ended).toMatchObject([
      { ok: false, stop: "time" },
      { ok: false, stop: "time" },
      { ok: false, stop: "time" },
      { ok: false, stop: "time" },
    ])
  })

  it("runs one account's scripts on every worker but one, queues the rest in order, and refuses only a full queue", async () => {
    const slots = Math.max(2, Math.min(4, availableParallelism() - 1))
    const share = slots - 1
    const queued = 8
    const order: string[] = []
    const held = new Map<string, () => void>()
    const holding: Operation = (verb, fields) =>
      new Promise((resolve) => {
        const who = (fields as { who: string }).who
        order.push(who)
        held.set(who, () => resolve({ ok: true, value: verb }))
      })
    const names = Array.from({ length: share + queued + 1 }, (_, at) => `agent-${String(at)}`)
    const ends = names.map((who) =>
      scripts.run({ account: "parallel", script: `insert({ who: "${who}" })`, operation: holding }),
    )
    while (order.length < share) await new Promise((resolve) => setImmediate(resolve))
    const refused = await ends.at(-1)
    expect(refused).toMatchObject({ ok: false, stop: "busy" })
    const other = await scripts.run({ account: "other", script: "1 + 1", operation: holding })
    expect(other).toMatchObject({ ok: true, result: 2 })
    expect([...order].sort()).toEqual(names.slice(0, share).sort())
    for (const who of names.slice(share, -1)) {
      const [first, free] = held.entries().next().value!
      held.delete(first)
      free()
      while (!held.has(who) && order.length < names.length - 1) await new Promise((resolve) => setImmediate(resolve))
      expect(order.at(-1)).toBe(who)
    }
    for (const free of held.values()) free()
    held.clear()
    expect((await Promise.all(ends.slice(0, -1))).every((end) => end.ok)).toBe(true)
  })

  it("runs a script, answers each operation at once and keeps the last value and the logs", async () => {
    const end = await runScript(
      `const a = insert({ kind: "text", at: 1 }); print("made", a.verb, a.fields.at); console.log({ n: 2 }); [a.verb, 6 * 7]`,
    )
    expect(end).toEqual({ ok: true, result: ["insert", 42], logs: ["made insert 1", '{"n":2}'] })
  })

  it("throws a refused operation into the script with its line, and a caught one lets it go on", async () => {
    const thrown = await runScript(`const a = 1\nrefuse({})\n`)
    expect(thrown).toMatchObject({ ok: false, stop: "threw", message: "Operation 1 (refuse): no.", line: 2 })
    const caught = await runScript(`try { refuse({}) } catch (e) { print(e.message) }; "on"`)
    expect(caught).toEqual({ ok: true, result: "on", logs: ["Operation 1 (refuse): no."] })
  })

  it("cuts long logs and a long thrown message inside the sandbox and says where", async () => {
    const long = await runScript(`const s = "x".repeat(1024 * 1024); for (let i = 0; i < 50; i++) print(s)`)
    expect(long).toEqual({
      ok: true,
      logs: [`${"x".repeat(resultChars)}…`, "Logs were cut at 20,000 characters: print less."],
    })
    const many = await runScript(`for (let i = 0; i < 60; i++) print(i)`)
    expect(many.logs).toEqual([...Array(50).keys()].map(String).concat("Logs were cut at 50 prints: print less."))
    const thrown = await runScript(`throw new Error("y".repeat(1024 * 1024))`)
    expect(thrown).toMatchObject({
      ok: false,
      stop: "threw",
      message: `${"y".repeat(resultChars)}… (cut at 20,000 characters)`,
    })
    const named = await runScript(`throw { name: "z".repeat(1024 * 1024), message: "no" }`)
    expect(named).toMatchObject({ ok: false, name: `${"z".repeat(resultChars)}… (cut at 20,000 characters)` })
  })

  it("stops a busy script at the time cap while the event loop and a second script keep answering", async () => {
    let ticks = 0
    const ticking = setInterval(() => (ticks += 1), 10)
    const started = performance.now()
    const busy = runScript("while (true) {}", "account-a", 1_500)
    await new Promise((resolve) => setTimeout(resolve, 200))
    const second = await runScript("1 + 1", "account-b")
    const answeredAfter = performance.now() - started
    const stopped = await busy
    clearInterval(ticking)
    expect(second).toMatchObject({ ok: true, result: 2 })
    expect(answeredAfter).toBeLessThan(1_000)
    expect(stopped).toMatchObject({ ok: false, stop: "time" })
    expect(ticks).toBeGreaterThan(60)
    expect(await runScript("3")).toMatchObject({ ok: true, result: 3 })
  })

  it("names the operation still working when the time cap stops a script, and none for a loop", async () => {
    let held: (() => void) | undefined
    const slow: Operation = (verb) =>
      new Promise((resolve) => {
        held = () => resolve({ ok: true, value: verb })
      })
    const waiting = await scripts.run({ account: "account-c", script: "insert({})", operation: slow, ms: 300 })
    held?.()
    expect(waiting).toMatchObject({ ok: false, stop: "time", working: "insert" })
    const looping = await runScript("while (true) {}", "account-c", 300)
    expect(looping).toMatchObject({ ok: false, stop: "time" })
    expect(looping).not.toHaveProperty("working")
  })

  it("names the slowest part of a drawing the time cap stopped, and forgets it for the next operation", async () => {
    const drawing: Operation = async (verb) => {
      if (verb === "refuse") {
        watching()?.slowest('<path id="Coast"> (900 ms of drawing)')
        return { ok: true, value: verb }
      }
      await new Promise((resolve) => setTimeout(resolve, 600))
      return { ok: true, value: verb }
    }
    const stuck: Operation = async (verb) => {
      watching()?.slowest('<path id="Coast"> (900 ms of drawing)')
      await new Promise((resolve) => setTimeout(resolve, 600))
      return { ok: true, value: verb }
    }
    const end = await scripts.run({ account: "account-e", script: "insert({})", operation: stuck, ms: 300 })
    expect(end).toMatchObject({ stop: "time", working: "insert", slowest: '<path id="Coast"> (900 ms of drawing)' })
    const { fields } = stopped({ ops: 1 }, end as Extract<ScriptEnd, { ok: false }>, "")
    expect(fields.note).toContain('Its slowest part so far was <path id="Coast"> (900 ms of drawing)')
    const later = await scripts.run({
      account: "account-e",
      script: "refuse({})\ninsert({})",
      operation: drawing,
      ms: 300,
    })
    expect(later).toMatchObject({ stop: "time", working: "insert" })
    expect(later).not.toHaveProperty("slowest")
  })

  it("keeps waiting for an operation's answer when the wake for the last answer lands late, over and over", async () => {
    const wake = vi.spyOn(Atomics, "notify")
    try {
      let ended = false
      let operations = 0
      const late: Operation = async (verb) => {
        operations += 1
        if (operations === 1) return { ok: true, value: verb }
        const flag = wake.mock.calls[0]![0]
        let woken = 0
        while (woken < 2_000 && !ended) {
          woken += Atomics.notify(flag, 0)
          await new Promise((resolve) => setImmediate(resolve))
        }
        return { ok: true, value: "answered" }
      }
      const end = await scripts
        .run({ account: "account-a", script: "insert({})\ninsert({})", operation: late })
        .finally(() => {
          ended = true
        })
      expect(end).toEqual({ ok: true, result: "answered", logs: [] })
    } finally {
      wake.mockRestore()
    }
  })

  it("stops an operation at its next hand-back once its script ran past the time cap", async () => {
    let answered = false
    let turnsAfter = 0
    const reading: Operation = async (verb) => {
      const until = performance.now() + 3_000
      while (performance.now() < until) {
        await handBack()
        if (answered) turnsAfter += 1
      }
      return { ok: true, value: verb }
    }
    const end = await scripts.run({ account: "account-d", script: "insert({})", operation: reading, ms: 300 })
    answered = true
    await new Promise((resolve) => setTimeout(resolve, 300))
    expect(end).toMatchObject({ ok: false, stop: "time", working: "insert" })
    expect(turnsAfter).toBe(0)
  })

  it("lets an account that waits take the next slot ahead of a busy account's next script", async () => {
    const slots = Math.max(2, Math.min(4, availableParallelism() - 1))
    const order: string[] = []
    const held = new Map<string, () => void>()
    const holding: Operation = (verb, fields) =>
      new Promise((resolve) => {
        const who = (fields as { who: string }).who
        order.push(who)
        held.set(who, () => resolve({ ok: true, value: verb }))
      })
    const runAs = (account: string, who: string) =>
      scripts.run({ account, script: `insert({ who: "${who}" })`, operation: holding })
    const busy = Array.from({ length: slots }, (_, at) => `busy-${String(at)}`)
    const first = busy.map((account) => runAs(account, `${account} first`))
    while (order.length < slots) await new Promise((resolve) => setImmediate(resolve))
    const again = busy.map((account) => runAs(account, `${account} again`))
    const waited = runAs("waiting", "waiting")
    held.get(`${busy[0]!} first`)!()
    await first[0]
    while (order.length < slots + 1) await new Promise((resolve) => setImmediate(resolve))
    expect(order[slots]).toBe("waiting")
    let done = false
    const all = Promise.all([...first, ...again, waited]).then(() => {
      done = true
    })
    while (!done) {
      for (const [who, release] of held) {
        held.delete(who)
        release()
      }
      await new Promise((resolve) => setImmediate(resolve))
    }
    await all
    expect(order.slice(slots + 1).sort()).toEqual(busy.map((account) => `${account} again`).sort())
  })

  it("never lets an account that starts waiting later take a slot ahead of one that waits, however many accounts it brings", async () => {
    const slots = Math.max(2, Math.min(4, availableParallelism() - 1))
    const order: string[] = []
    const held = new Map<string, () => void>()
    const holding: Operation = (verb, fields) =>
      new Promise((resolve) => {
        const who = (fields as { who: string }).who
        order.push(who)
        held.set(who, () => resolve({ ok: true, value: verb }))
      })
    const runAs = (account: string, who: string) =>
      scripts.run({ account, script: `insert({ who: "${who}" })`, operation: holding })
    const release = async (who: string) => {
      while (!held.has(who)) await new Promise((resolve) => setImmediate(resolve))
      held.get(who)!()
      held.delete(who)
    }
    const once = runAs("honest", "honest once")
    await release("honest once")
    await once
    for (let at = 0; at < 3 * slots; at += 1) {
      const filler = runAs(`filler-${String(at)}`, `filler-${String(at)}`)
      await release(`filler-${String(at)}`)
      await filler
    }
    const holds = Array.from({ length: slots }, (_, at) => runAs(`hold-${String(at)}`, `hold-${String(at)}`))
    while (order.filter((who) => who.startsWith("hold-")).length < slots)
      await new Promise((resolve) => setImmediate(resolve))
    const honest = runAs("honest", "honest again")
    const fresh = Array.from({ length: 3 * slots }, (_, at) => runAs(`fresh-${String(at)}`, `fresh-${String(at)}`))
    const before = order.length
    await release("hold-0")
    while (order.length === before) await new Promise((resolve) => setImmediate(resolve))
    const first = order[before]
    const all = Promise.all([...holds, honest, ...fresh])
    let done = false
    void all.then(() => {
      done = true
    })
    while (!done) {
      for (const [who, free] of held) {
        held.delete(who)
        free()
      }
      await new Promise((resolve) => setImmediate(resolve))
    }
    expect(first).toBe("honest again")
  })

  it("stops a script that grows past its memory or its stack", async () => {
    const fits = await runScript("new ArrayBuffer(40 * 1024 * 1024).byteLength")
    expect(fits).toMatchObject({ ok: true, result: 40 * 1024 * 1024 })
    const grown = await runScript("new ArrayBuffer(65 * 1024 * 1024)")
    expect(grown).toMatchObject({ ok: false, stop: "threw", message: "out of memory" })
    const deep = await runScript("function f(n) { return f(n + 1) + 1 }\nf(0)")
    expect(deep).toMatchObject({ ok: false, stop: "threw", message: "stack overflow", line: 1 })
    expect(scriptLimits).toMatchObject({ memory: 64 * 1024 * 1024, stack: 1024 * 1024 })
  })

  it("gives a script no network, no modules, no process and no files", async () => {
    const end = await runScript(
      "[typeof fetch, typeof require, typeof process, typeof XMLHttpRequest, typeof Deno, typeof Bun, typeof setTimeout, typeof globalThis.os, typeof globalThis.std]",
    )
    expect(end).toEqual({ ok: true, result: Array(9).fill("undefined"), logs: [] })
    const imported = await runScript(`import("node:fs")`)
    expect(imported.ok ? imported.result : imported).not.toHaveProperty("readFileSync")
  })
})
