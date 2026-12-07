import { readNamedDeck, readStopRun } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { deckDesignProblems, designCodes } from "@airdesign/taste"

import { answered, hostRefused, refused, told, type Answer } from "./answer.js"
import type { DeckHost, Opened } from "./deck-host.js"
import { executeTool } from "./execute-tool.js"
import { fillScript } from "./fill-bands.js"
import { worded, type Problem } from "./problem-words.js"
import { layoutOf, listed } from "./problems-answer.js"

async function runSlides(host: DeckHost, opened: Extract<Opened, { ok: true }>, runId: string) {
  const run = await host.run(opened.deck, runId)
  if (!run.ok) return []
  const slides = new Set<doom.NodeId>()
  for (const raw of run.edits) {
    const landed = doom.readLanded(raw, opened.fold)
    if (doom.isRefusal(landed)) continue
    for (const write of landed.writes) {
      const slide = doom.slideOf(opened.fold, write.node)
      if (slide !== undefined && doom.onDeck(opened.fold.nodes, slide)) slides.add(slide)
    }
  }
  return [...slides]
}

const advised: ReadonlySet<string> = new Set(designCodes)

async function filled(
  host: DeckHost,
  opened: Extract<Opened, { ok: true }>,
  runId: string,
  agent: string,
  once: string,
) {
  const slides = await runSlides(host, opened, runId)
  if (slides.length === 0) return opened
  const laid = await layoutOf(host, opened.deck, opened.fold, () => slides)
  const script = fillScript(opened.fold, laid.problems)
  if (script === "") return opened
  await executeTool({ deck: opened.deck, runId, script }, { id: agent }, `${once}-fill`, host, new Set())
  const again = await host.open(opened.deck)
  return again.ok ? again : opened
}

async function signOff(host: DeckHost, opened: Extract<Opened, { ok: true }>, runId: string) {
  const slides = await runSlides(host, opened, runId)
  if (slides.length === 0) return []
  const laid = await layoutOf(host, opened.deck, opened.fold, () => slides)
  return [...laid.problems, ...worded(opened.fold, deckDesignProblems(opened.fold))].filter(
    ({ code }) => !advised.has(code),
  )
}

const acceptShown = 300
const refusedRuns = new Set<string>()
const runsHeld = 10_000

function remember(key: string): void {
  refusedRuns.delete(key)
  refusedRuns.add(key)
  for (const oldest of refusedRuns) {
    if (refusedRuns.size <= runsHeld) break
    refusedRuns.delete(oldest)
  }
}

const openWords = (problems: readonly Problem[]) =>
  `The run is still open: ${String(problems.length)} ${problems.length === 1 ? "problem remains" : "problems remain"} on the slides it changed. Fix each with airdesign_execute and stop again. Only when one must stay as it is, stop again with accept and one line on why.`

export async function stopRunTool(raw: unknown, agent: string, once: string, host: DeckHost): Promise<Answer> {
  const named = readNamedDeck(raw)
  if (!named.ok) return refused(named.refusal)
  const opened = await host.open(named.deck)
  if (!opened.ok) return hostRefused(opened)
  const parsed = readStopRun(raw)
  if (!parsed.ok) return refused(parsed.refusal)
  const run = opened.fold.runs.get(parsed.runId)
  if (run === undefined || run.agent !== agent) return refused("run-fenced", { rev: opened.rev })
  if (run.phase === "stopped")
    return answered("That run had already stopped.", {
      ok: true,
      deck: opened.deck,
      rev: opened.rev,
      runId: parsed.runId,
    })
  const problems = await signOff(host, await filled(host, opened, parsed.runId, agent, once), parsed.runId)
  const key = `${opened.deck}/${parsed.runId}`
  const shown = refusedRuns.has(key)
  if (problems.length > 0 && (parsed.accept === undefined || !shown)) {
    remember(key)
    return told(false, {
      ok: false,
      refusal: "sign-off",
      deck: opened.deck,
      rev: opened.rev,
      runId: parsed.runId,
      problems: listed(problems),
      note: openWords(problems),
    })
  }
  refusedRuns.delete(key)
  const landed = await host.edit(parsed.deck, {
    once,
    author: { kind: "agent", id: agent, run: parsed.runId },
    writes: [],
    phase: "stop",
  })
  if (!landed.ok) return hostRefused(landed)
  const kept =
    problems.length === 0 ? "" : ` ${String(problems.length)} accepted: ${(parsed.accept ?? "").slice(0, acceptShown)}`
  return answered(`The run has stopped.${kept}`, { ok: true, deck: landed.deck, rev: landed.rev, runId: parsed.runId })
}
