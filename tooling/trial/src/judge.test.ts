import "./test-home.ts"
import { createCanvas } from "@napi-rs/canvas"
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it, vi } from "vitest"
import { runCli } from "./cli.ts"
import { scratchDir } from "./fixture.ts"
import {
  callEstimateUsd,
  judgeModels,
  JudgeFailed,
  pairVerdict,
  roundOf,
  runJudge,
  scoreRound,
  type Answered,
  type Ask,
  type Call,
  type Pick,
} from "./judge.ts"
import { finalText, readPick } from "./judge-ask.ts"
import { order, readPlan } from "./trial.ts"

vi.setConfig({ testTimeout: 30_000 })

const exhibitTask = path.join(import.meta.dirname, "..", "tasks", "exhibit", "task.json")

const picture = (file: string, shade: number) => {
  const canvas = createCanvas(64, 36)
  const context = canvas.getContext("2d")
  context.fillStyle = `rgb(${shade} ${shade} ${shade})`
  context.fillRect(0, 0, 64, 36)
  mkdirSync(path.dirname(file), { recursive: true })
  writeFileSync(file, canvas.toBuffer("image/png"))
}

const trialFolder = (arms: readonly string[], briefs: readonly string[], runs = 3) => {
  const root = scratchDir("trial-judge-")
  const folder = path.join(root, "trial")
  const groups = briefs.flatMap((brief) => arms.map((arm) => ({ label: `${brief}-${arm}`, arm, brief })))
  const slots = order(groups, runs)
  mkdirSync(folder, { recursive: true })
  writeFileSync(
    path.join(folder, "plan.json"),
    JSON.stringify({ kind: "run", task: exhibitTask, taskHash: "x", groups, runs, slots, command: "trial run" }),
  )
  for (const slot of slots) {
    const at = path.join(folder, "runs", slot.id, "1")
    picture(path.join(at, "slide.jpg"), arms.indexOf(slot.arm) * 100 + slot.index)
    writeFileSync(
      path.join(at, "record.json"),
      JSON.stringify({
        ...slot,
        attempt: 1,
        seconds: 60,
        outcome: { kind: "done", status: "passed", exit: 0, checks: [] },
        counts: {
          turns: 4,
          requests: 4,
          toolCalls: 3,
          tools: {},
          toolErrors: 0,
          denials: 0,
          tokensIn: 9,
          tokensOut: 9,
          costUsd: 0.03,
        },
      }),
    )
  }
  const refs = path.join(root, "refs")
  for (const brief of briefs) picture(path.join(refs, `${brief}.png`), 250)
  return { root, folder, refs }
}

const attemptsOf = (folder: string, arm: string, brief: string, builds: readonly number[]) =>
  readPlan(folder)
    .slots.filter((slot) => slot.arm === arm && slot.brief === brief && builds.includes(slot.index))
    .map((slot) => path.join(folder, "runs", slot.id, "1"))

const losePictures = (folder: string, arm: string, brief: string, builds: readonly number[]) => {
  for (const attempt of attemptsOf(folder, arm, brief, builds)) rmSync(path.join(attempt, "slide.jpg"))
}

const loseRuns = (folder: string, arm: string, brief: string, builds: readonly number[]) => {
  for (const attempt of attemptsOf(folder, arm, brief, builds)) rmSync(attempt, { recursive: true })
}

type Seen = { readonly call: Call; readonly folder: string; readonly a: Buffer; readonly b: Buffer }

const standIn = (choose: (call: Call) => "first" | "second" | "tie", seen: Seen[] = []): Ask => {
  return async (call, folder) => {
    seen.push({
      call,
      folder,
      a: readFileSync(path.join(folder, "A.png")),
      b: readFileSync(path.join(folder, "B.png")),
    })
    const side = choose(call)
    const pick: Pick = side === "tie" ? "tie" : (side === "first") === (call.order === "ab") ? "A" : "B"
    return { pick, reason: "stand-in", costUsd: callEstimateUsd[call.model]! }
  }
}

const judge = async (cwd: string, ask: Ask | undefined, ...args: string[]) => {
  const out: string[] = []
  const err: string[] = []
  const code = await runCli(
    ["judge", ...args],
    { out: (line) => out.push(line), err: (line) => err.push(line) },
    {
      cwd,
      ask: () =>
        ask ??
        (async () => {
          throw new Error("a model was asked")
        }),
    },
  )
  return { code, out: out.join("\n"), err: err.join("\n") }
}

const ledgerUsd = (folder: string) =>
  readFileSync(path.join(folder, "judge", "ledger.jsonl"), "utf8")
    .trim()
    .split("\n")
    .reduce((sum, line) => sum + (JSON.parse(line) as { costUsd: number }).costUsd, 0)

const show = async (cwd: string, folder: string) => {
  const out: string[] = []
  await runCli(["show", folder], { out: (line) => out.push(line), err: (line) => out.push(line) }, { cwd })
  return out.join("\n")
}

describe("judge", () => {
  it("refuses to run without a cap", async () => {
    const { root, refs } = trialFolder(["main"], ["column"])
    const seen: Seen[] = []
    const refused = await judge(
      root,
      standIn(() => "tie", seen),
      "trial",
      "--refs",
      refs,
    )
    expect(refused.code).toBe(2)
    expect(refused.err).toContain("judge needs --cap <dollars>")
    expect(
      (
        await judge(
          root,
          standIn(() => "tie", seen),
          "trial",
          "--refs",
          refs,
          "--cap",
          "0",
        )
      ).code,
    ).toBe(2)
    expect(
      (
        await judge(
          root,
          standIn(() => "tie", seen),
          "trial",
          "--refs",
          refs,
          "--cap",
          "Infinity",
        )
      ).code,
    ).toBe(2)
    expect(seen).toEqual([])
  })

  it("stops before the next call would pass the cap, and keeps a ledger", async () => {
    const { root, folder, refs } = trialFolder(["main"], ["column"])
    const seen: Seen[] = []
    const stopped = await judge(
      root,
      standIn(() => "second", seen),
      "trial",
      "--refs",
      refs,
      "--cap",
      "0.2",
    )
    expect(stopped.code).toBe(1)
    expect(seen.map((each) => each.call.id)).toEqual(["column-1-opus-ab", "column-1-opus-ba", "column-1-sonnet-ab"])
    expect(stopped.out).toContain("stopped before column-1-sonnet-ba")
    const ledger = readFileSync(path.join(folder, "judge", "ledger.jsonl"), "utf8")
      .trim()
      .split("\n")
    const spent = ledger.reduce((sum, line) => sum + (JSON.parse(line) as { costUsd: number }).costUsd, 0)
    expect(ledger).toHaveLength(3)
    expect(spent).toBeLessThanOrEqual(0.2)
    const again = await judge(
      root,
      standIn(() => "second", seen),
      "trial",
      "--refs",
      refs,
      "--cap",
      "0.2",
    )
    expect(again.code).toBe(1)
    expect(seen).toHaveLength(3)
  })

  it("charges at least each call's estimate, before the call, whatever the judge reports", async () => {
    const { root, folder, refs } = trialFolder(["main"], ["column", "table"])
    let asked = 0
    const free = await judge(
      root,
      async () => {
        asked++
        return { pick: "tie", reason: "", costUsd: 0 }
      },
      "trial",
      "--refs",
      refs,
      "--cap",
      "0.2",
    )
    expect(free.code).toBe(1)
    expect(asked).toBe(3)
    expect(ledgerUsd(folder)).toBeLessThanOrEqual(0.2)
    const dear = trialFolder(["main"], ["column"])
    const budgets: number[] = []
    await judge(
      dear.root,
      async (call, _folder, budget) => {
        budgets.push(budget)
        if (call.order === "ba") throw new JudgeFailed("no pick in the answer", 0.5)
        return { pick: "tie", reason: "", costUsd: 0.3 }
      },
      "trial",
      "--refs",
      dear.refs,
      "--cap",
      "2",
    )
    expect(budgets).toEqual([2, 1.7])
    expect(ledgerUsd(dear.folder)).toBeCloseTo(0.8)
  })

  it("refuses a second judge on the same folder while the first runs", async () => {
    const { folder, refs } = trialFolder(["main"], ["column"])
    const round = roundOf(readPlan(folder), refs)
    let asked = 0
    const options = {
      cap: 0.3,
      dry: false,
      models: judgeModels,
      say: () => {},
      ask: async () => {
        asked++
        await new Promise((resolve) => setImmediate(resolve))
        return { pick: "tie" as const, reason: "", costUsd: 0.075 }
      },
    }
    const [first, second] = await Promise.allSettled([
      runJudge(folder, round, options),
      runJudge(folder, round, options),
    ])
    expect(first.status).toBe("fulfilled")
    expect(second.status).toBe("rejected")
    expect(ledgerUsd(folder)).toBeLessThanOrEqual(0.3)
    expect(asked).toBe(4)
  })

  it("refuses a ledger line it cannot price, before any call", async () => {
    const { root, folder, refs } = trialFolder(["main"], ["column"])
    mkdirSync(path.join(folder, "judge"), { recursive: true })
    for (const line of ['{"id":"x","costUsd":"abc"}', "{broken"]) {
      writeFileSync(path.join(folder, "judge", "ledger.jsonl"), `${line}\n`)
      const seen: Seen[] = []
      const refused = await judge(
        root,
        standIn(() => "tie", seen),
        "trial",
        "--refs",
        refs,
        "--cap",
        "25",
      )
      expect(refused.code).toBe(2)
      expect(refused.err).toContain("holds no cost")
      expect(seen).toEqual([])
    }
  })

  it("asks both models in both orders, with the pictures swapped", async () => {
    const { root, refs } = trialFolder(["main"], ["column"], 1)
    const seen: Seen[] = []
    const done = await judge(
      root,
      standIn(() => "tie", seen),
      "trial",
      "--refs",
      refs,
      "--cap",
      "5",
    )
    expect(done.code).toBe(0)
    expect(seen.map((each) => [each.call.model, each.call.order])).toEqual([
      ["claude-opus-5-5", "ab"],
      ["claude-opus-5-5", "ba"],
      ["claude-sonnet-5-5", "ab"],
      ["claude-sonnet-5-5", "ba"],
    ])
    const [ab, ba] = seen
    for (const each of seen) expect(path.basename(each.folder)).toMatch(/^[0-9a-f]{12}$/)
    expect(new Set(seen.map((each) => each.folder)).size).toBe(4)
    expect(ab!.a.equals(ba!.b)).toBe(true)
    expect(ab!.b.equals(ba!.a)).toBe(true)
    expect(ab!.a.equals(ab!.b)).toBe(false)
  })

  it("writes the pairs and prints the planned count and cost in dry mode, asking no model", async () => {
    const { root, folder, refs } = trialFolder(["main"], ["column", "table"])
    const dry = await judge(root, undefined, "trial", "--refs", refs, "--cap", "25", "--dry")
    expect(dry.code).toBe(0)
    expect(dry.out).toContain("24 judge calls planned, 24 still to ask, about $1.38")
    expect(readdirSync(path.join(folder, "judge", "pairs"))).toHaveLength(24)
    expect(existsSync(path.join(folder, "judge", "ledger.jsonl"))).toBe(false)
  })

  it("takes --dry-run as --dry, so a judge run that says dry asks no model", async () => {
    const { root, folder, refs } = trialFolder(["main"], ["column", "table"])
    const seen: Seen[] = []
    const dry = await judge(
      root,
      standIn(() => "first", seen),
      "trial",
      "--refs",
      refs,
      "--cap",
      "25",
      "--dry-run",
    )
    expect(dry.code).toBe(0)
    expect(seen).toEqual([])
    expect(dry.out).toContain("asked no model")
    expect(existsSync(path.join(folder, "judge", "ledger.jsonl"))).toBe(false)
  })

  it("scores a reference round: ours picked or tied on a brief by majority of its builds", async () => {
    const { root, folder, refs } = trialFolder(["main"], ["column", "table", "waterfall"])
    const choose = (call: Call) =>
      call.brief === "column" ? "tie" : call.brief === "table" && call.build !== 3 ? "second" : "first"
    await judge(root, standIn(choose), "trial", "--refs", refs, "--cap", "25")
    expect(await show(root, folder)).toContain("main picked or tied on 2 of 3 briefs against the references")
  })

  it("scores two arms: a tie is not a win for the change", async () => {
    const { root, folder } = trialFolder(["main", "change"], ["column", "table", "waterfall"])
    const choose = (call: Call) =>
      call.brief === "column" ? "tie" : call.brief === "table" ? "second" : call.build === 1 ? "second" : "first"
    const done = await judge(root, standIn(choose), "trial", "--cap", "25")
    expect(done.out).toContain("change beats main on 1 of 3 briefs; better needs at least 2 of 3, so not shown better")
    expect(await show(root, folder)).toContain("change beats main on 1 of 3 briefs")
  })

  it("gives a build to the other arm when one arm finished with no picture", async () => {
    const { root, folder } = trialFolder(["main", "change"], ["column", "table", "waterfall"])
    losePictures(folder, "change", "table", [1, 2])
    losePictures(folder, "change", "waterfall", [1, 2, 3])
    losePictures(folder, "main", "waterfall", [1, 2])
    const seen: Seen[] = []
    const done = await judge(
      root,
      standIn(() => "second", seen),
      "trial",
      "--cap",
      "25",
    )
    expect(new Set(seen.map((each) => each.call.pair))).toEqual(
      new Set(["column-1", "column-2", "column-3", "table-3"]),
    )
    expect(done.out).toContain("change beats main on 1 of 3 briefs; better needs at least 2 of 3, so not shown better")
  })

  it("counts a reference build as lost when ours finished with no picture", async () => {
    const { root, folder, refs } = trialFolder(["main"], ["column", "table"])
    losePictures(folder, "main", "table", [2, 3])
    await judge(
      root,
      standIn(() => "second"),
      "trial",
      "--refs",
      refs,
      "--cap",
      "25",
    )
    expect(await show(root, folder)).toContain("main picked or tied on 1 of 2 briefs against the references")
  })

  it("leaves a brief out and names it when one of its builds never finished", async () => {
    const { root, folder } = trialFolder(["main", "change"], ["column", "table"])
    loseRuns(folder, "change", "table", [1, 2])
    const done = await judge(
      root,
      standIn(() => "second"),
      "trial",
      "--cap",
      "25",
    )
    expect(done.out).toContain("change beats main on 1 of 1 briefs")
    expect(done.out).toContain("(1 not fully built or judged: table)")
  })

  it("decides no pair for a judge that always prefers the left picture", async () => {
    const { root, folder, refs } = trialFolder(["main"], ["column", "table", "waterfall"])
    const left: Ask = async (call) => ({ pick: "A", reason: "left", costUsd: callEstimateUsd[call.model]! })
    const done = await judge(root, left, "trial", "--refs", refs, "--cap", "25")
    expect(done.out).toContain("0 of 9 pairs decided in both orders, 9 split")
    expect(await show(root, folder)).toContain("main picked or tied on 0 of 3 briefs against the references")
    const arms = trialFolder(["main", "change"], ["column", "table"])
    const both = await judge(arms.root, left, "trial", "--cap", "25")
    expect(both.out).toContain("0 of 6 pairs decided in both orders, 6 split")
    expect(both.out).toContain("change beats main on 0 of 2 briefs")
  })

  it("decides every pair for a judge that names the same slide in both orders", async () => {
    const { root } = trialFolder(["main", "change"], ["column", "table"])
    const done = await judge(
      root,
      standIn(() => "second"),
      "trial",
      "--cap",
      "25",
    )
    expect(done.out).toContain("6 of 6 pairs decided in both orders, 0 split")
    expect(done.out).toContain("change beats main on 2 of 2 briefs")
  })

  it("settles a split only with a third judge read in both orders, by --decides", async () => {
    const { root, folder } = trialFolder(["main", "change"], ["column"], 1)
    const left: Ask = async (call) => ({ pick: "A", reason: "left", costUsd: callEstimateUsd[call.model]! })
    const done = await judge(root, left, "trial", "--cap", "25")
    expect(done.out).toContain("split: column-1")
    const file = path.join(root, "third.json")
    const write = (answers: unknown) =>
      writeFileSync(file, JSON.stringify({ model: "hy4-flash-free", vendor: "tencent", answers }))
    write({ "column-1": { ab: { pick: "B", reason: "right" } } })
    expect((await judge(root, undefined, "trial", "--decides", file)).err).toContain("both orders")
    write({ "column-2": { ab: { pick: "B", reason: "" }, ba: { pick: "A", reason: "" } } })
    expect((await judge(root, undefined, "trial", "--decides", file)).err).toContain("not a split")
    write({ "column-1": { ab: { pick: "A", reason: "" }, ba: { pick: "A", reason: "" } } })
    const still = await judge(root, undefined, "trial", "--decides", file)
    expect(still.code).toBe(0)
    expect(await show(root, folder)).toContain("0 of 1 pairs decided in both orders, 1 split")
    write({ "column-1": { ab: { pick: "B", reason: "right" }, ba: { pick: "A", reason: "right" } } })
    expect((await judge(root, undefined, "trial", "--decides", file)).code).toBe(0)
    const shown = await show(root, folder)
    expect(shown).toContain("1 of 1 pairs decided in both orders, 0 split")
    expect(shown).toContain("change beats main on 1 of 1 briefs")
  })

  it("says what a split is in its help", async () => {
    const out: string[] = []
    await runCli(["--help"], { out: (line) => out.push(line), err: () => {} })
    expect(out.join("\n")).toContain("split: the two display orders named different slides")
  })

  it("refuses references for two arms and wants them for one", async () => {
    const two = trialFolder(["main", "change"], ["column"])
    expect((await judge(two.root, undefined, "trial", "--refs", two.refs, "--cap", "1")).err).toContain("drop --refs")
    const one = trialFolder(["main"], ["column"])
    expect((await judge(one.root, undefined, "trial", "--cap", "1")).err).toContain("pass --refs")
  })
})

describe("scoring", () => {
  const answer = (pick: Pick, order: "ab" | "ba") => ({ pick, order })

  it("weighs every answer by the side it names, not its letter", () => {
    expect(pairVerdict([answer("A", "ab"), answer("B", "ba")])).toBe("first")
    expect(pairVerdict([answer("tie", "ab"), answer("tie", "ba")])).toBe("tie")
    expect(pairVerdict([answer("B", "ab"), answer("A", "ba"), answer("B", "ab"), answer("tie", "ba")])).toBe("second")
  })

  it("calls a pair split when its two display orders name different slides", () => {
    expect(pairVerdict([answer("A", "ab"), answer("A", "ba")])).toBe("split")
    expect(pairVerdict([answer("A", "ab"), answer("B", "ab"), answer("B", "ba"), answer("B", "ba")])).toBe("split")
  })

  it("refuses a verdict on a pair read in one order", () => {
    expect(() => pairVerdict([answer("A", "ab"), answer("B", "ab")])).toThrow("both display orders")
  })

  it("leaves out a brief with an unanswered call", () => {
    const call = (build: number, order: "ab" | "ba"): Call => ({
      id: `column-${build}-${order}`,
      pair: `column-${build}`,
      brief: "column",
      build,
      model: "claude-opus-5-5",
      order,
      first: "a",
      second: "b",
    })
    const calls = [call(1, "ab"), call(1, "ba")]
    const answered = new Map<string, Answered>([["column-1-ab", { ...calls[0]!, pick: "B", reason: "", costUsd: 0 }]])
    expect(scoreRound("reference", calls, answered)).toEqual({
      round: "reference",
      briefs: [],
      n: 0,
      m: 0,
      unjudged: ["column"],
      splits: [],
      judged: 0,
    })
  })
})

describe("reading a judge's answer", () => {
  it("takes the pick from the last result line and refuses anything else", () => {
    const transcript = [
      JSON.stringify({ type: "assistant", message: { content: [] } }),
      JSON.stringify({ type: "result", result: 'Looking.\n{"pick": "B", "reason": "Sharper."}' }),
    ].join("\n")
    expect(readPick(finalText(transcript))).toEqual({ pick: "B", reason: "Sharper." })
    expect(readPick('{"pick": "C"}')).toBeUndefined()
    expect(readPick("no json")).toBeUndefined()
  })
})
