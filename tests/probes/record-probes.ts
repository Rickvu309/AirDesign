import { readFileSync, writeFileSync } from "node:fs"

import { type Answer, callTool, guides, type Session } from "@airdesign/agent"
import { evalDeckId, memoryDecks, suite } from "@airdesign/agent/testing/evals"
import * as doom from "@airdesign/doom"
import { blocks, styles } from "@airdesign/taste"
import { it } from "vitest"

import { fontShelf, shelfFolder } from "../../tooling/pdf/font-shelf.mjs"
import { FontMetrics } from "../../apps/api/src/platform/font-metrics.js"
import { FontSource } from "../../apps/api/src/platform/font-source.js"

type Probe = {
  readonly tool: string
  readonly args: Readonly<Record<string, unknown>>
  readonly deck?: boolean
  readonly over?: "guides" | "kit" | "styles" | "blocks"
}

const names = (over: NonNullable<Probe["over"]>): readonly string[] => {
  const library = blocks()
  if (over === "guides") return guides("deck").map(({ name }) => name)
  if (over === "styles") return styles.map(({ id }) => id)
  if (over === "blocks") return library.map(({ name }) => name)
  const jobs = [...new Set(library.flatMap((block) => block.jobs))]
  return [...library.map(({ name }) => name), ...jobs.map((job) => `jobs/${job}`)]
}

const filled = (value: unknown, name: string): unknown =>
  typeof value === "string"
    ? value.replaceAll("$name", name)
    : Array.isArray(value)
      ? value.map((each) => filled(each, name))
      : typeof value === "object" && value !== null
        ? Object.fromEntries(Object.entries(value).map(([key, each]) => [key, filled(each, name)]))
        : value

const asSent = (answer: Answer) => ({
  content: [
    ...answer.screenshots.map((data) => ({ type: "image", data, mimeType: "image/jpeg" })),
    { type: "text", text: JSON.stringify(answer.fields) },
  ],
  structuredContent: answer.fields,
  ...(answer.ok ? {} : { isError: true }),
})

const steady = (answer: Answer): string => {
  const text = JSON.stringify(asSent(answer))
  const runId = answer.fields.runId
  return typeof runId === "string" ? text.replaceAll(runId, "<runId>") : text
}

it("records what an outside agent gets for every probe", { timeout: 1_800_000 }, async () => {
  const given = process.env.PROBES_FILE
  const out = process.env.RECORD_OUT
  if (given === undefined || out === undefined) throw new Error("set PROBES_FILE and RECORD_OUT")
  const probes = JSON.parse(readFileSync(given, "utf8")) as { readonly calls: Probe[]; readonly each: Probe[] }
  const lines: string[] = []
  let calls = 0
  const session: Session = { agent: "eval", mint: () => `call${String((calls += 1))}` }
  const metrics = new FontMetrics(new FontSource(fontShelf(shelfFolder)))
  const fresh = () => {
    calls = 0
    const start = suite[0]!.task.deck()
    return {
      ...memoryDecks(() => start, new Map([[evalDeckId, start]])),
      measure: (
        folds: readonly doom.Doom[],
        layers?: readonly doom.NodeId[],
        extra?: readonly string[],
        scope?: readonly doom.NodeId[],
      ) => metrics.measure(folds, Number.POSITIVE_INFINITY, layers, extra, scope),
    }
  }
  const record = async (key: string, tool: string, args: unknown, decks = fresh()) => {
    const answer = await callTool(tool, args, session, decks)
    lines.push(JSON.stringify({ key, tool, args, ok: answer.ok, answer: steady(answer) }))
    return answer
  }
  const guideBytes: Record<string, number> = {}
  for (const probe of probes.calls) {
    const args = probe.deck === true ? { deck: evalDeckId, ...probe.args } : probe.args
    await record(`${probe.tool} ${JSON.stringify(probe.args)}`, probe.tool, args)
  }
  for (const probe of probes.each) {
    for (const name of names(probe.over!)) {
      const asked = filled(probe.args, name) as Readonly<Record<string, unknown>>
      const args = probe.deck === true ? { deck: evalDeckId, ...asked } : asked
      await record(`${probe.tool} ${JSON.stringify(asked)}`, probe.tool, args)
      if (probe.over !== "guides") continue
      const alone = await callTool(probe.tool, args, { ...session, guided: true }, fresh())
      guideBytes[name] = doom.bytesOf(JSON.stringify(asSent(alone)))
    }
  }
  for (const [index, row] of suite.entries()) {
    for (const [kind, attempt] of [
      ["reference", row.reference],
      ["wrong", row.wrong.attempt],
    ] as const) {
      const decks = fresh()
      for (const [at, step] of attempt.entries())
        await record(`suite ${String(index)} ${kind} step ${String(at)} ${step.name}`, step.name, step.raw, decks)
      await record(
        `suite ${String(index)} ${kind} end get()`,
        "airdesign_execute",
        { deck: evalDeckId, script: "get()" },
        decks,
      )
    }
  }
  writeFileSync(out, `${lines.join("\n")}\n`)
  writeFileSync(`${out}.budgets.json`, `${JSON.stringify({ guideBytes }, null, 2)}\n`)
})
