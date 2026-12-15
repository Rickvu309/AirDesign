import * as doom from "@airdesign/doom"
import { BlockPropertyError, rebuildOf } from "@airdesign/taste"
import { designCopy } from "@/copy/design-copy"
import { intentWrites } from "./editor-intents"
import { tellRefusal } from "./refusal-told"

const people = new Set(["team-grid", "profile", "persona", "contact"])

export function personAbove(view: doom.Doom, id: doom.NodeId | undefined): doom.NodeId | undefined {
  for (let at = id; at !== undefined; at = doom.propOf(view.nodes.get(at), "parent")?.id) {
    const origin = doom.propOf(view.nodes.get(at), "origin")
    if (origin !== undefined && people.has(origin.block) && shownOf(origin) !== undefined) return at
  }
  return undefined
}

function shownOf(origin: doom.Props["origin"]): "bust" | "initials" | undefined {
  if (origin.block === "profile" && origin.props.subjectKind === "organisation") return undefined
  return origin.props.face === "bust" ? "bust" : "initials"
}

export function shownFace(view: doom.Doom, block: doom.NodeId): "bust" | "initials" | undefined {
  const origin = doom.propOf(view.nodes.get(block), "origin")
  return origin === undefined || !people.has(origin.block) ? undefined : shownOf(origin)
}

export function faceWrites(view: doom.Doom, mint: () => doom.NodeId, block: doom.NodeId, face: "bust" | "initials") {
  const node = view.nodes.get(block)
  const origin = doom.propOf(node, "origin")
  const box = doom.propOf(node, "box")
  if (origin === undefined || box === undefined || shownOf(origin) === undefined) return null
  try {
    const { base, next } = rebuildOf(origin, { face }, { ...doom.deckOf(view), room: { w: box.w, h: box.h } })
    return intentWrites(view, [{ op: "rebuild", target: block, base, next }], { mint })
  } catch (error) {
    if (!(error instanceof BlockPropertyError)) throw error
    tellRefusal(designCopy.faceRefused)
    return null
  }
}
