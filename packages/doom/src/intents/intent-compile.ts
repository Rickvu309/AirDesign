import { compileInsertLayer } from "./intent-add.js"
import { compileGroup, compileMove, compileRemove, compileUngroup } from "./intent-arrange.js"
import { compileSet } from "./intent-set.js"
import { compileFilm } from "./intent-film.js"
import { compileInsertSlide } from "./intent-slide.js"
import { compileCopy, compileDefine, compilePaste, compileVariables } from "./intent-copy.js"
import { compileReorder } from "./intent-reorder.js"
import { compileReplace } from "./intent-replace.js"
import { compileRebuild } from "./intent-rebuild.js"
import { compileRedraw } from "./intent-redraw.js"
import { compileRepaint } from "./intent-repaint.js"
import { resettled } from "./intent-formats.js"
import type { Intent, IntentRefusal } from "./intent-read.js"
import { type Draft, type Reading, Stop, draftOf } from "./intent-draft.js"
import type { NodeId } from "../model/index.js"
import type { Write } from "../model/index.js"
import type { Doom } from "../model/index.js"
import { freeLineEnds } from "../history/index.js"
import { namedWrites } from "./intent-named.js"
import { measureWith } from "../layout/index.js"
import type { PlacementRules } from "./placement-rules.js"
import type { StartRules } from "./start-rules.js"

const estimate = measureWith({})

const listed = (ids: readonly NodeId[]) => `${ids[0] ?? ""}${ids.length > 1 ? `+${ids.length - 1}` : ""}`

export function nameOf(intent: Intent): string {
  switch (intent.op) {
    case "insert":
      return `insert ${intent.kind}`
    case "update":
    case "replace":
    case "ungroup":
    case "rebuild":
    case "repaint":
    case "redraw":
      return `${intent.op} ${intent.target}`
    case "define":
      return `define ${Object.keys(intent.entries).join(" ")}`
    case "film":
      return `film ${intent.shot?.target ?? Object.keys(intent.entries ?? {}).join(" ")}`
    case "copy":
    case "move":
    case "reorder":
    case "remove":
    case "group":
      return `${intent.op} ${listed(intent.targets)}`
    case "paste":
      return `paste ${intent.piece.name ?? intent.piece.type}`
    case "variables":
      return "variables"
  }
}

function compileOne(draft: Draft, intent: Intent, starts: StartRules): void {
  switch (intent.op) {
    case "insert":
      return intent.kind === "slide"
        ? compileInsertSlide(draft, intent, starts)
        : compileInsertLayer(draft, intent, starts)
    case "update":
      return compileSet(draft, intent)
    case "replace":
      return compileReplace(draft, intent)
    case "copy":
      return compileCopy(draft, intent)
    case "paste":
      return compilePaste(draft, intent)
    case "rebuild":
      return compileRebuild(draft, intent)
    case "repaint":
      return compileRepaint(draft, intent)
    case "redraw":
      return compileRedraw(draft, intent)
    case "define":
      return compileDefine(draft, intent)
    case "film":
      return compileFilm(draft, intent, starts)
    case "move":
      return compileMove(draft, intent)
    case "reorder":
      return compileReorder(draft, intent)
    case "remove":
      return compileRemove(draft, intent)
    case "group":
      return compileGroup(draft, intent)
    case "ungroup":
      return compileUngroup(draft, intent)
    case "variables":
      return compileVariables(draft, intent)
  }
}

export function compileIntent(
  doom: Doom,
  intent: Intent,
  mint: () => NodeId,
  placement: PlacementRules,
  starts: StartRules,
  reading: Reading = {},
): readonly Write[] | IntentRefusal {
  const minted: NodeId[] = []
  const mints = () => {
    const id = mint()
    minted.push(id)
    return id
  }
  const draft = draftOf(doom, mints, placement, reading)
  try {
    compileOne(draft, intent, starts)
    draft.writes.push(...resettled(draft, intent, [...minted], (each, next) => compileOne(each, next, starts)))
    draft.writes.push(...namedWrites(draft, intent))
    return freeLineEnds(doom, draft.writes, reading.measure ?? estimate, doom, reading.read ?? doom)
  } catch (thrown) {
    if (thrown instanceof Stop) return { ...thrown.refusal, change: nameOf(intent) }
    throw thrown
  }
}
