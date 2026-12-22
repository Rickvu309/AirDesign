import { readNamedDeck, readRun } from "@airdesign/catalog"
import * as doom from "@airdesign/doom"
import { figureProblems } from "@airdesign/taste"

import { parted } from "./advisories.js"
import { answered, hostRefused, refused, type Answer } from "./answer.js"
import type { DeckHost } from "./deck-host.js"
import { worded } from "./problem-words.js"

const shownOpen = 2

function openFigures(
  fold: doom.Doom,
  run: { readonly slide?: doom.NodeId; readonly changedSlides?: readonly doom.NodeId[] },
) {
  const slides = doom.slidesOf(fold).map(({ id }) => id)
  const changed = run.changedSlides ?? (run.slide === undefined ? slides : [run.slide])
  const found = parted(
    worded(
      fold,
      figureProblems(
        fold,
        slides.filter((slide) => changed.includes(slide)),
      ),
    ),
  ).problems
  if (found.length === 0) return { note: "", fields: {} }
  const more = found.length - shownOpen
  return {
    note: ` ${String(found.length)} figure finding${found.length === 1 ? " is" : "s are"} still open${more > 0 ? `, ${String(more)} not listed` : ""}: fix each in a new call, or tell the person why it stays.`,
    fields: { problems: found.slice(0, shownOpen).map(({ code, node, note }) => ({ code, node, note })) },
  }
}

export async function stopRunTool(raw: unknown, agent: string, once: string, host: DeckHost): Promise<Answer> {
  const named = readNamedDeck(raw)
  if (!named.ok) return refused(named.refusal)
  const opened = await host.open(named.deck)
  if (!opened.ok) return hostRefused(opened)
  const parsed = readRun(raw)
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
  const landed = await host.edit(parsed.deck, {
    once,
    author: { kind: "agent", id: agent, run: parsed.runId },
    writes: [],
    phase: "stop",
  })
  if (!landed.ok) return hostRefused(landed)
  const open = openFigures(opened.fold, run)
  return answered(`The run has stopped.${open.note}`, {
    ok: true,
    deck: landed.deck,
    rev: landed.rev,
    runId: parsed.runId,
    ...open.fields,
  })
}
