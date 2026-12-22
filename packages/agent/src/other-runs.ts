import * as doom from "@airdesign/doom"
import { quote } from "@airdesign/taste"

import { told, type Answer } from "./answer.js"

const nameLimit = 60

const shownName = (name: string): string =>
  name
    .replace(/[\p{Cc}\p{Cf}]/gu, "")
    .trim()
    .slice(0, nameLimit)

type OtherRun = { readonly agent: string; readonly wrote: number; readonly slide?: doom.NodeId }

function sentence(each: OtherRun): string {
  const who = each.agent === "" ? "Another agent" : `The agent named ${quote(each.agent)}`
  const where = each.slide === undefined ? "" : ` on slide ${each.slide}`
  return `${who} has a run open on this deck, last writing${where} at rev ${String(each.wrote)}.`
}

export function withOtherRuns(read: Answer, fold: doom.Doom, agent: string): Answer {
  if (!read.ok) return read
  const latest = new Map<string, doom.ListedRun>()
  for (const run of doom.liveRuns(fold)) {
    const place = JSON.stringify([run.agent, run.slide])
    if (run.agent !== agent && run.wrote > (latest.get(place)?.wrote ?? -1)) latest.set(place, run)
  }
  const otherRuns: OtherRun[] = [...latest.values()].map((run) => ({
    agent: shownName(run.name),
    wrote: run.wrote,
    ...(run.slide === undefined ? {} : { slide: run.slide }),
  }))
  if (otherRuns.length === 0) return read
  const note = [
    read.fields.note,
    ...otherRuns.map(sentence),
    "Read again before you change a layer it may be changing.",
  ]
  return told(true, { ...read.fields, note: note.join(" "), otherRuns })
}
