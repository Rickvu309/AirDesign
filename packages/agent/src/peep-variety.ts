import * as doom from "@airdesign/doom"
import { assignPeep } from "@airdesign/taste"

const fields = ["pose", "hair", "face", "clothes", "skin", "hairInk"] as const

function takenOf(existing: readonly Readonly<Record<string, unknown>>[]) {
  const taken = {
    pose: [] as string[],
    hair: [] as string[],
    face: [] as string[],
    clothes: [] as string[],
    skin: [] as string[],
    hairInk: [] as string[],
  }
  for (const props of existing) {
    for (const field of fields) {
      const value = props[field]
      if (typeof value === "string") taken[field].push(value)
    }
  }
  return taken
}

export function peepVariety(
  view: doom.Doom,
  parent: doom.NodeId,
  name: unknown,
  asked: Readonly<Record<string, unknown>>,
  props: unknown,
) {
  if (name !== "peep" || typeof props !== "object" || props === null || Array.isArray(props))
    return { props, note: undefined as string | undefined }
  const slide = doom.slideOf(view, parent)
  const nodes = slide === undefined ? [] : [view.nodes.get(slide), ...doom.descendantsOf(view, slide)]
  const existing = nodes.flatMap((node) => {
    const origin = node === undefined ? undefined : doom.propOf(node, "origin")
    return origin?.block === "peep" ? [origin.props as Readonly<Record<string, unknown>>] : []
  })
  const varied = assignPeep(existing.length, asked, takenOf(existing))
  const next: Record<string, unknown> = { ...props }
  for (const field of fields) {
    if (!Object.hasOwn(asked, field)) next[field] = varied.props[field]
  }
  return { props: next, note: varied.note }
}
